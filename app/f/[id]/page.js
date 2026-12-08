'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import AuthPanel from '@/components/AuthPanel';
import FieldInput from '@/components/FieldInput';
import Logo from '@/components/Logo';
import Modal from '@/components/Modal';
import { useAuth } from '@/components/AuthProvider';
import { apiFetch } from '@/lib/api';
import { genId } from '@/lib/shared';

function isFieldAnswered(field, value) {
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(value) && value.length === 0) return false;
  if (field?.type === 'payment' && typeof value === 'object') {
    const hasTxn = !!String(value.transactionId || '').trim();
    const hasShot = !!value.screenshot?.url;
    const hasCustomAmt = field.amountMode === 'custom' && Number(value.amount) > 0;
    return hasTxn || hasShot || hasCustomAmt;
  }
  return true;
}

function validateSingleField(field, value) {
  if (field.type === 'section') return '';
  const empty = !isFieldAnswered(field, value);
  if (empty) {
    return field.required ? 'This question is required.' : '';
  }
  if (field.type === 'email') {
    const v = String(value).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address.';
  }
  if (field.type === 'phone') {
    const digits = String(value).replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return 'Enter a valid phone number.';
  }
  if (field.type === 'time' && !/^\d{2}:\d{2}$/.test(String(value))) {
    return 'Enter a valid time.';
  }
  if (field.type === 'number' && !Number.isFinite(Number(value))) {
    return 'Enter a valid number.';
  }
  if (field.type === 'file') {
    if (!value || typeof value !== 'object' || !value.url) {
      return 'Please upload a valid file.';
    }
    const maxBytes = (field.maxSizeMb || 5) * 1024 * 1024;
    if (Number(value.size || 0) > maxBytes) {
      return `File must be under ${field.maxSizeMb || 5} MB.`;
    }
  }
  if (field.type === 'location') {
    const lat = Number(value?.lat);
    const lng = Number(value?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return 'Pick a location on the map or use current location.';
    }
  }
  if (field.type === 'payment') {
    const amt = field.amountMode === 'custom' ? Number(value?.amount) : Number(field.amount || value?.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return 'Enter a valid payment amount greater than 0.';
    }
    const txn = String(value?.transactionId || '').trim();
    const hasTxn = txn.length >= 4;
    const hasShot = !!value?.screenshot?.url;
    const mode = field.proofMode || 'either';
    if (mode === 'transaction' && !hasTxn) return 'Please enter your Transaction ID / UTR.';
    if (mode === 'screenshot' && !hasShot) return 'Please upload your payment screenshot.';
    if (mode === 'both' && (!hasTxn || !hasShot)) {
      return 'Please enter Transaction ID and upload payment screenshot.';
    }
    if (mode === 'either' && !hasTxn && !hasShot) {
      return 'Please enter Transaction ID / UTR or upload payment screenshot.';
    }
  }
  return '';
}

function splitFormSections(fields = []) {
  const sections = [];
  let cur = { header: null, items: [] };
  for (const f of fields) {
    if (f.type === 'section') {
      if (cur.header || cur.items.length) sections.push(cur);
      cur = { header: f, items: [] };
    } else {
      cur.items.push(f);
    }
  }
  if (cur.header || cur.items.length) sections.push(cur);
  return sections;
}

export default function PublicFormPage() {
  const { id } = useParams();
  const { user, loading: authLoading, logout } = useAuth();

  const [form, setForm] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [embed, setEmbed] = useState(false);

  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [captcha, setCaptcha] = useState(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState(null);
  const submittingRef = useRef(false);
  const submissionIdRef = useRef(genId('r'));

  // Used by 'focused' (Step-by-Step), 'exam' (IIT-JEE/NEET CBT), and multi-section pagination
  const [step, setStep] = useState(0);
  const [sectionIdx, setSectionIdx] = useState(0);
  const [examIdx, setExamIdx] = useState(0);
  const [examVisited, setExamVisited] = useState({});
  const [examMarked, setExamMarked] = useState({});
  const [examSeconds, setExamSeconds] = useState(0);
  const [appBannerHref, setAppBannerHref] = useState('');
  const [hideAppBanner, setHideAppBanner] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportEmail, setReportEmail] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportErr, setReportErr] = useState('');
  const [reportSent, setReportSent] = useState(false);

  // ?embed=1 -> compact layout with transparent background (for iframes)
  useEffect(() => {
    const isEmbed = new URLSearchParams(window.location.search).get('embed') === '1';
    setEmbed(isEmbed);
    document.body.classList.toggle('is-embed', isEmbed);
    if (!isEmbed && typeof navigator !== 'undefined') {
      const ua = navigator.userAgent || '';
      if (/Android/i.test(ua)) {
        const fallback = encodeURIComponent(window.location.href);
        setAppBannerHref(
          `intent://forms.softmax.in/f/${id}#Intent;scheme=https;package=in.softmax.forms.softmax_forms_app;S.browser_fallback_url=${fallback};end`
        );
      } else if (/iPhone|iPad|iPod/i.test(ua)) {
        setAppBannerHref(`softmaxforms://f/${id}`);
      }
    }
    return () => document.body.classList.remove('is-embed');
  }, [id]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiFetch(`/api/public/forms/${id}`, { auth: false });
        if (!alive) return;
        setForm(res.form);
        document.title = `${res.form.title} · Softmax Forms`;
      } catch (e) {
        if (alive) setLoadError(e.message);
      }
    })();
    return () => { alive = false; };
  }, [id]);

  const loadCaptcha = useCallback(async () => {
    try {
      setCaptcha(await apiFetch('/api/captcha', { auth: false }));
      setCaptchaAnswer('');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (form?.settings?.captcha) loadCaptcha();
  }, [form, loadCaptcha]);

  useEffect(() => {
    if (form?.theme?.style !== 'exam' || doneMessage !== null) return undefined;
    const t = setInterval(() => setExamSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [form?.theme?.style, doneMessage]);

  // Tell the parent page how tall the form is, so the iframe can auto-resize.
  useEffect(() => {
    if (!embed || typeof window === 'undefined' || window.parent === window) return undefined;
    const send = () =>
      window.parent.postMessage(
        { type: 'softmax-forms:height', id, height: document.documentElement.scrollHeight },
        '*'
      );
    send();
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(send);
      ro.observe(document.body);
    }
    window.addEventListener('resize', send);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', send);
    };
  }, [embed, id, form, doneMessage, user, step]);

  const setAnswer = (fid, value) => {
    setAnswers((a) => ({ ...a, [fid]: value }));
    if (errors[fid]) setErrors((e) => ({ ...e, [fid]: undefined }));
    if (formError) setFormError('');
  };

  async function submit(e) {
    e.preventDefault();
    if (submittingRef.current) return;
    setFormError('');

    const errs = {};
    for (const f of form.fields) {
      const msg = validateSingleField(f, answers[f.id]);
      if (msg) errs[f.id] = msg;
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please answer the highlighted questions.');
      const firstId = Object.keys(errs)[0];
      const allSections = splitFormSections(form?.fields || []);
      if (allSections.length > 1) {
        const sIdx = allSections.findIndex((sec) => sec.items.some((it) => it.id === firstId));
        if (sIdx >= 0) setSectionIdx(sIdx);
      }
      if (form?.theme?.style === 'focused') {
        const idx = (form.fields || []).filter((f) => f.type !== 'section').findIndex((f) => f.id === firstId);
        if (idx >= 0) setStep(idx);
      } else if (form?.theme?.style === 'exam') {
        const idx = (form.fields || []).filter((f) => f.type !== 'section').findIndex((f) => f.id === firstId);
        if (idx >= 0) setExamIdx(idx);
      } else {
        setTimeout(() => {
          document.querySelector(`[data-qid="${firstId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 40);
      }
      return;
    }
    if (form.settings.captcha && !captchaAnswer.trim()) {
      setFormError('Please solve the captcha to continue.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/public/forms/${id}/submit`, {
        method: 'POST',
        body: {
          answers,
          submissionId: submissionIdRef.current,
          captchaToken: captcha?.token,
          captchaAnswer,
          website: honeypot,
        },
      });
      submissionIdRef.current = genId('r');
      setDoneMessage(res.message || 'Thanks! Your response has been recorded.');
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err.fields) {
        setErrors(err.fields);
        if (form?.theme?.style === 'focused') {
          const firstErrId = Object.keys(err.fields)[0];
          const idx = (form.fields || []).filter((f) => f.type !== 'section').findIndex((f) => f.id === firstErrId);
          if (idx >= 0) setStep(idx);
        }
      }
      setFormError(err.message);
      if (form.settings.captcha) loadCaptcha();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function another() {
    submissionIdRef.current = genId('r');
    setAnswers({});
    setErrors({});
    setFormError('');
    setDoneMessage(null);
    setStep(0);
    setSectionIdx(0);
    setExamIdx(0);
    setExamVisited({});
    setExamMarked({});
    setExamSeconds(0);
    if (form.settings.captcha) loadCaptcha();
  }

  async function submitAbuseReport() {
    if (reportBusy || !form) return;
    setReportErr('');
    setReportBusy(true);
    try {
      await apiFetch(`/api/public/forms/${id}/report`, {
        method: 'POST',
        auth: false,
        body: {
          reason: reportReason,
          details: reportDetails,
          reporterEmail: reportEmail || user?.email || '',
        },
      });
      setReportSent(true);
      setReportDetails('');
    } catch (e) {
      setReportErr(e.message || 'Could not submit report.');
    } finally {
      setReportBusy(false);
    }
  }

  const themeStyleKey = form?.theme?.style || 'classic';
  const themeStyle = { '--brand': form?.theme?.color || '#6c4cf5' };
  const isWideContainer = ['exam', 'split', 'bento', 'compact'].includes(themeStyleKey);
  const wrap = (children) => (
    <div className={`public-page themed theme-${themeStyleKey} ${embed ? 'is-embed' : ''}`} style={themeStyle}>
      <div className={`public-inner ${isWideContainer ? 'public-inner-wide' : ''} ${themeStyleKey === 'exam' ? 'public-inner-exam' : ''}`}>
        {!embed && appBannerHref && !hideAppBanner && (
          <div className="open-app-banner">
            <div className="open-app-text">
              <Logo size={20} text={false} />
              <span>Fill seamlessly in the <b>Softmax Forms</b> app</span>
            </div>
            <div className="open-app-actions">
              <a className="btn btn-primary btn-sm" href={appBannerHref}>
                Open in App
              </a>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Dismiss"
                onClick={() => setHideAppBanner(true)}
              >
                ×
              </button>
            </div>
          </div>
        )}
        {children}
        {(!embed || (form && !form.isAdminForm)) && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 18 }}>
            {!embed && (
              <a className="powered" style={{ marginTop: 0 }} href="/" target="_blank" rel="noreferrer">
                <Logo size={20} text={false} /> Powered by Softmax Forms
              </a>
            )}
            {form && !form.isAdminForm && (
              <button
                type="button"
                className="link-btn muted"
                style={{ fontSize: 12.5 }}
                onClick={() => {
                  setReportSent(false);
                  setReportErr('');
                  setReportOpen(true);
                }}
              >
                🚩 Report abuse
              </button>
            )}
          </div>
        )}
        <Modal
          open={reportOpen}
          onClose={() => !reportBusy && setReportOpen(false)}
          title="🚩 Report Abuse"
          width={460}
          footer={
            reportSent ? (
              <button type="button" className="btn btn-primary" onClick={() => setReportOpen(false)}>
                Close
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-ghost" onClick={() => setReportOpen(false)} disabled={reportBusy}>
                  Cancel
                </button>
                <button type="button" className="btn btn-danger" onClick={submitAbuseReport} disabled={reportBusy}>
                  {reportBusy ? 'Sending…' : 'Submit Report'}
                </button>
              </>
            )
          }
        >
          {reportSent ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <b>Thank you for reporting this form.</b>
              <p className="muted">Our Admin team has received your report and will review this form shortly.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              <p className="muted" style={{ fontSize: 13.5 }}>
                Let the Admin team know if this form contains spam, phishing, payment fraud, or abusive content.
              </p>
              <label className="field" style={{ margin: 0 }}>
                <span className="label">Reason</span>
                <select className="select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                  <option value="spam">Spam or unsolicited advertising</option>
                  <option value="phishing">Phishing / asking for passwords or OTP</option>
                  <option value="scam">Payment scam or fraud</option>
                  <option value="harassment">Harassment or hate speech</option>
                  <option value="inappropriate">Inappropriate or illegal content</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="label">Details (optional)</span>
                <textarea
                  className="textarea"
                  rows={3}
                  maxLength={1000}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe what looks wrong…"
                />
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="label">Your email (optional)</span>
                <input
                  className="input"
                  type="email"
                  value={reportEmail}
                  onChange={(e) => setReportEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              {reportErr && <div className="alert alert-error">{reportErr}</div>}
            </div>
          )}
        </Modal>
      </div>
    </div>
  );

  /* ---------------- states ---------------- */
  if (loadError) {
    return wrap(
      <div className="public-card center-card">
        <div className="empty-icon">🔍</div>
        <h2>Form not found</h2>
        <p className="muted">{loadError}</p>
      </div>
    );
  }

  if (!form) {
    return wrap(<div className="center-screen small"><div className="spinner" /></div>);
  }

  if (doneMessage !== null) {
    return wrap(
      <div className="public-card center-card">
        <div className="success-mark">✓</div>
        <h2>Response submitted</h2>
        <p className="muted pre-line">{doneMessage}</p>
        {!form.settings.oneResponsePerUser && (
          <button className="btn btn-ghost" onClick={another}>Submit another response</button>
        )}
      </div>
    );
  }

  if (form.planExpired) {
    return wrap(
      <div className="public-card center-card">
        <div className="empty-icon">⏳</div>
        <h2>{form.title}</h2>
        <p className="muted">
          <strong>Plan expired</strong> — This form is paused and cannot accept responses until the owner renews their plan.
        </p>
      </div>
    );
  }

  if (!form.settings.acceptResponses) {
    return wrap(
      <div className="public-card center-card">
        <div className="empty-icon">🔒</div>
        <h2>{form.title}</h2>
        <p className="muted">This form is not accepting responses right now.</p>
      </div>
    );
  }

  if (form.settings.requireSignin) {
    if (authLoading) return wrap(<div className="center-screen small"><div className="spinner" /></div>);
    if (!user) {
      return wrap(
        <div className="public-card gate">
          <div className="public-accent" />
          <h1>{form.title}</h1>
          <p className="muted">Please sign in to fill out this form. Your email will be saved with your response.</p>
          <AuthPanel mode="login" switchable />
          {embed && (
            <p className="hint">
              Sign-in not working inside this page?{' '}
              <a href={`/f/${id}`} target="_blank" rel="noreferrer">Open the form in a new tab</a>.
            </p>
          )}
        </div>
      );
    }
  }

  const fields = form.fields || [];
  const answerFields = fields.filter((f) => f.type !== 'section');
  const answeredCount = answerFields.filter((f) => isFieldAnswered(f, answers[f.id])).length;
  const sections = splitFormSections(fields);
  const hasMultiSections = sections.length > 1;
  const safeSectionIdx = Math.min(sectionIdx, Math.max(0, sections.length - 1));
  const activeSection = sections[safeSectionIdx] || { header: null, items: [] };
  const isLastSection = safeSectionIdx >= sections.length - 1;

  const nextSection = () => {
    const errs = {};
    for (const f of activeSection.items) {
      const msg = validateSingleField(f, answers[f.id]);
      if (msg) errs[f.id] = msg;
    }
    if (Object.keys(errs).length) {
      setErrors((prev) => ({ ...prev, ...errs }));
      setFormError('Please answer the required questions in this section.');
      return;
    }
    setFormError('');
    setSectionIdx((i) => Math.min(sections.length - 1, i + 1));
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  /* ---------------- exam portal theme (IIT-JEE / NEET CBT interface) ---------------- */
  if (themeStyleKey === 'exam') {
    const formatClock = (sec) => {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      const pad = (n) => String(n).padStart(2, '0');
      return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    };

    const safeExamIdx = answerFields.length ? Math.min(examIdx, answerFields.length - 1) : 0;
    const curField = answerFields[safeExamIdx] || null;
    const hasSectionHeaders = sections.some((s) => s.header);

    const fieldSectionMap = {};
    let runningHeader = null;
    for (const f of fields) {
      if (f.type === 'section') runningHeader = f;
      else fieldSectionMap[f.id] = runningHeader;
    }
    const activeSecHeader = curField ? fieldSectionMap[curField.id] : null;

    const getBoxStatus = (f, idx) => {
      const answered = isFieldAnswered(f, answers[f.id]);
      const marked = !!examMarked[f.id];
      const visited = idx === safeExamIdx || !!examVisited[f.id] || answered || marked;
      if (answered && marked) return 'ans-marked';
      if (marked) return 'marked';
      if (answered) return 'ans';
      if (visited) return 'not-ans';
      return 'not-visited';
    };

    const counts = { ans: 0, 'not-ans': 0, marked: 0, 'ans-marked': 0, 'not-visited': 0 };
    answerFields.forEach((f, idx) => {
      counts[getBoxStatus(f, idx)] += 1;
    });

    const goToQuestion = (nextIndex) => {
      if (curField) {
        setExamVisited((v) => ({ ...v, [curField.id]: true }));
      }
      setExamIdx(Math.max(0, Math.min(answerFields.length - 1, nextIndex)));
    };

    const saveAndNext = () => {
      if (safeExamIdx < answerFields.length - 1) goToQuestion(safeExamIdx + 1);
      else if (curField) setExamVisited((v) => ({ ...v, [curField.id]: true }));
    };

    const markForReviewAndNext = () => {
      if (!curField) return;
      setExamVisited((v) => ({ ...v, [curField.id]: true }));
      setExamMarked((m) => ({ ...m, [curField.id]: true }));
      if (safeExamIdx < answerFields.length - 1) {
        setExamIdx(safeExamIdx + 1);
      }
    };

    const clearCurrentResponse = () => {
      if (!curField) return;
      setAnswer(curField.id, undefined);
      setExamMarked((m) => {
        if (!m[curField.id]) return m;
        const copy = { ...m };
        delete copy[curField.id];
        return copy;
      });
    };

    return wrap(
      <>
        {form.settings.requireSignin && user && (
          <div className="signed-strip">
            Signed in as <b>{user.email}</b>
            <button type="button" className="link-btn" onClick={logout}>Switch account</button>
          </div>
        )}

        <form onSubmit={submit} noValidate className="cbt-shell">
          <div className="cbt-topbar">
            <div className="cbt-topbar-main">
              <div>
                <div className="cbt-kicker-row">
                  <span className="exam-kicker">CBT Exam Portal</span>
                  <span className="cbt-ans-badge">{answeredCount}/{answerFields.length} Answered</span>
                </div>
                <h1>{form.title}</h1>
                {form.description && <p className="cbt-desc pre-line">{form.description}</p>}
              </div>
              <div className="cbt-timer-box">
                <span>Time Elapsed</span>
                <b>⏱ {formatClock(examSeconds)}</b>
              </div>
            </div>

            {form.headerImageUrl && (
              <img src={form.headerImageUrl} alt={form.title} className="header-img-banner cbt-header-img" />
            )}

            {hasSectionHeaders && (
              <div className="cbt-sec-tabs" role="tablist">
                {sections.map((sec, si) => {
                  const firstAnsId = sec.items[0]?.id;
                  const targetIdx = firstAnsId ? answerFields.findIndex((x) => x.id === firstAnsId) : -1;
                  const isActiveSec = curField && sec.items.some((it) => it.id === curField.id);
                  return (
                    <button
                      key={sec.header?.id || `sec-${si}`}
                      type="button"
                      disabled={targetIdx < 0}
                      className={`cbt-sec-tab ${isActiveSec ? 'active' : ''}`}
                      onClick={() => targetIdx >= 0 && goToQuestion(targetIdx)}
                    >
                      <span>{sec.header?.label || `Section ${si + 1}`}</span>
                      <small>{sec.items.length}</small>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="cbt-workspace">
            {/* Left Sidebar: Question Number Boxes & Legend */}
            <aside className="cbt-palette-panel">
              <div className="cbt-palette-head">
                <strong>Question Palette</strong>
                <span>Q {answerFields.length ? safeExamIdx + 1 : 0}/{answerFields.length}</span>
              </div>

              <div className="cbt-legend">
                <div><i className="cbt-dot ans" /> <b>{counts.ans}</b> Answered</div>
                <div><i className="cbt-dot not-ans" /> <b>{counts['not-ans']}</b> Not Answered</div>
                <div><i className="cbt-dot marked" /> <b>{counts.marked}</b> Marked</div>
                <div><i className="cbt-dot ans-marked" /> <b>{counts['ans-marked']}</b> Ans &amp; Marked</div>
                <div><i className="cbt-dot not-visited" /> <b>{counts['not-visited']}</b> Not Visited</div>
              </div>

              <div className="cbt-grid">
                {answerFields.map((f, i) => {
                  const status = getBoxStatus(f, i);
                  const isCurrent = i === safeExamIdx;
                  const hasErr = !!errors[f.id];
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`cbt-box ${status} ${isCurrent ? 'current' : ''} ${hasErr ? 'err' : ''}`}
                      onClick={() => goToQuestion(i)}
                      title={f.label || `Question ${i + 1}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>

              <div className="cbt-palette-submit">
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit Exam'}
                </button>
              </div>
            </aside>

            {/* Right Pane: Active Question Stage & CBT Controls */}
            <section className="cbt-question-panel">
              {activeSecHeader && (
                <div className="cbt-section-strip">
                  {activeSecHeader.imageUrl && (
                    <img
                      src={activeSecHeader.imageUrl}
                      alt={activeSecHeader.label || 'Section'}
                      className="cbt-sec-img"
                    />
                  )}
                  <div>
                    <strong>{activeSecHeader.label || 'Section'}</strong>
                    {activeSecHeader.description && (
                      <p className="pre-line">{activeSecHeader.description}</p>
                    )}
                  </div>
                </div>
              )}

              {curField ? (
                <div className="cbt-stage-card">
                  <div className="cbt-qhead">
                    <div className="cbt-qhead-left">
                      <span className="cbt-qnum">Question No. {safeExamIdx + 1}</span>
                      {examMarked[curField.id] && (
                        <span className="cbt-marked-pill">★ Marked for Review</span>
                      )}
                    </div>
                    <span className="cbt-qtotal">of {answerFields.length}</span>
                  </div>

                  <FieldInput
                    key={curField.id}
                    formId={id}
                    field={curField}
                    index={safeExamIdx}
                    themeStyle="exam"
                    value={answers[curField.id]}
                    onChange={(v) => setAnswer(curField.id, v)}
                    error={errors[curField.id]}
                  />
                </div>
              ) : (
                <div className="cbt-stage-card muted">No questions in this assessment yet.</div>
              )}

              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hp"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />

              {form.settings.captcha && (
                <div className="exam-footer-card">
                  <div className="captcha" style={{ marginTop: 0 }}>
                    <div className="captcha-q">
                      <span>Captcha</span>
                      <b>{captcha ? captcha.question : 'Loading…'}</b>
                      <button type="button" className="icon-btn" title="New question" onClick={loadCaptcha}>↻</button>
                    </div>
                    <input
                      className="input"
                      inputMode="numeric"
                      placeholder="Your answer"
                      value={captchaAnswer}
                      onChange={(e) => setCaptchaAnswer(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {formError && <div className="alert alert-error">{formError}</div>}

              <div className="cbt-actions">
                <div className="cbt-actions-left">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={saveAndNext}
                  >
                    {safeExamIdx < answerFields.length - 1 ? 'Save & Next →' : 'Save Response ✓'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost cbt-btn-review"
                    onClick={markForReviewAndNext}
                  >
                    Mark for Review &amp; Next
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={clearCurrentResponse}
                    disabled={!curField || (!isFieldAnswered(curField, answers[curField.id]) && !examMarked[curField.id])}
                  >
                    Clear Response
                  </button>
                </div>

                <div className="cbt-actions-right">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => goToQuestion(safeExamIdx - 1)}
                    disabled={safeExamIdx === 0}
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => goToQuestion(safeExamIdx + 1)}
                    disabled={safeExamIdx >= answerFields.length - 1}
                  >
                    Next →
                  </button>
                  <button type="submit" className="btn btn-primary cbt-submit-main" disabled={submitting}>
                    {submitting ? 'Submitting…' : 'Submit Exam'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        </form>
      </>
    );
  }

  /* ---------------- focused (step-by-step) theme ---------------- */
  if (themeStyleKey === 'focused' && answerFields.length > 0) {
    const hasCaptchaStep = !!form.settings.captcha;
    const totalSteps = answerFields.length + (hasCaptchaStep ? 1 : 0);
    const safeStep = Math.min(step, totalSteps - 1);
    const isCaptchaStep = hasCaptchaStep && safeStep === answerFields.length;
    const currentField = isCaptchaStep ? null : answerFields[safeStep];
    const isLastStep = safeStep === totalSteps - 1;
    const pct = Math.round(((safeStep + 1) / totalSteps) * 100);

    const goNext = () => {
      if (currentField) {
        const msg = validateSingleField(currentField, answers[currentField.id]);
        if (msg) {
          setErrors((e) => ({ ...e, [currentField.id]: msg }));
          return;
        }
      }
      setFormError('');
      setStep((s) => Math.min(totalSteps - 1, s + 1));
    };

    const goPrev = () => {
      setFormError('');
      setStep((s) => Math.max(0, s - 1));
    };

    return wrap(
      <>
        {form.settings.requireSignin && user && (
          <div className="signed-strip">
            Signed in as <b>{user.email}</b>
            <button type="button" className="link-btn" onClick={logout}>Switch account</button>
          </div>
        )}

        <form className="public-card focused-card" onSubmit={submit} noValidate>
          {safeStep === 0 && form.headerImageUrl && (
            <img src={form.headerImageUrl} alt={form.title} className="header-img-banner" />
          )}
          <div className="focused-top">
            <div className="focused-brand-row">
              <div className="focused-form-name">{form.title}</div>
              <div className="focused-step-count">
                {isCaptchaStep ? 'Final step' : `Question ${safeStep + 1} of ${answerFields.length}`}
              </div>
            </div>
            <div className="focused-progress">
              <div className="focused-progress-fill" style={{ width: `${pct}%` }} />
            </div>
            {safeStep === 0 && form.description && (
              <p className="public-desc pre-line" style={{ marginTop: 12 }}>{form.description}</p>
            )}
          </div>

          <div className="focused-stage">
            {currentField ? (
              <FieldInput
                key={currentField.id}
                formId={id}
                field={currentField}
                index={safeStep}
                themeStyle="focused"
                value={answers[currentField.id]}
                onChange={(v) => setAnswer(currentField.id, v)}
                error={errors[currentField.id]}
                onEnterAdvance={!isLastStep ? goNext : undefined}
              />
            ) : (
              <div className="captcha" style={{ marginTop: 8 }}>
                <div className="captcha-q">
                  <span>Quick verification</span>
                  <b>{captcha ? captcha.question : 'Loading…'}</b>
                  <button type="button" className="icon-btn" title="New question" onClick={loadCaptcha}>↻</button>
                </div>
                <input
                  className="input"
                  inputMode="numeric"
                  placeholder="Your answer"
                  value={captchaAnswer}
                  onChange={(e) => setCaptchaAnswer(e.target.value)}
                />
              </div>
            )}
          </div>

          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hp"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />

          {formError && <div className="alert alert-error">{formError}</div>}

          <div className="focused-nav">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={goPrev}
              disabled={safeStep === 0 || submitting}
            >
              ← Back
            </button>

            <div className="focused-dots" aria-hidden="true">
              {answerFields.map((f, idx) => (
                <button
                  key={f.id}
                  type="button"
                  className={`focused-dot ${idx === safeStep ? 'active' : ''} ${isFieldAnswered(f, answers[f.id]) ? 'done' : ''} ${errors[f.id] ? 'err' : ''}`}
                  onClick={() => setStep(idx)}
                  title={`Go to question ${idx + 1}`}
                />
              ))}
            </div>

            {isLastStep ? (
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit ✓'}
              </button>
            ) : (
              <button type="button" className="btn btn-primary btn-lg" onClick={goNext}>
                Next →
              </button>
            )}
          </div>
        </form>
      </>
    );
  }

  /* ---------------- split studio layout (completely new non-Google layout) ---------------- */
  if (themeStyleKey === 'split') {
    const pct = answerFields.length ? Math.round((answeredCount / answerFields.length) * 100) : 0;
    const renderItems = hasMultiSections ? activeSection.items : fields;
    return wrap(
      <>
        {form.settings.requireSignin && user && (
          <div className="signed-strip">
            Signed in as <b>{user.email}</b>
            <button type="button" className="link-btn" onClick={logout}>Switch account</button>
          </div>
        )}
        <form className="split-shell" onSubmit={submit} noValidate>
          <aside className="split-sidebar">
            {form.headerImageUrl && (
              <img src={form.headerImageUrl} alt={form.title} className="header-img-banner" style={{ marginBottom: 14 }} />
            )}
            <span className="split-badge">Softmax Form</span>
            <h1>{form.title}</h1>
            {form.description && <p className="split-desc pre-line">{form.description}</p>}
            <div className="split-prog-box">
              <div className="split-prog-row">
                <span>Completion</span>
                <b>{pct}%</b>
              </div>
              <div className="split-prog-track"><div style={{ width: `${pct}%` }} /></div>
              <small>{answeredCount} of {answerFields.length} questions answered</small>
            </div>
            {hasMultiSections && (
              <div className="split-sec-nav">
                {sections.map((s, si) => (
                  <button
                    type="button"
                    key={si}
                    className={`split-sec-pill ${si === safeSectionIdx ? 'on' : ''}`}
                    onClick={() => setSectionIdx(si)}
                  >
                    <span>{si + 1}</span>
                    <b>{s.header?.label || `Section ${si + 1}`}</b>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <div className="split-main">
            {hasMultiSections && activeSection.header && (
              <FieldInput formId={id} field={activeSection.header} themeStyle="split" />
            )}
            {renderItems.map((f, i) => (
              <FieldInput
                key={f.id}
                formId={id}
                field={f}
                index={i}
                themeStyle="split"
                value={answers[f.id]}
                onChange={(v) => setAnswer(f.id, v)}
                error={errors[f.id]}
              />
            ))}

            <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />

            {(!hasMultiSections || isLastSection) && form.settings.captcha && (
              <div className="q-style-split captcha" style={{ marginTop: 0 }}>
                <div className="captcha-q">
                  <span>Captcha</span>
                  <b>{captcha ? captcha.question : 'Loading…'}</b>
                  <button type="button" className="icon-btn" title="New question" onClick={loadCaptcha}>↻</button>
                </div>
                <input className="input" inputMode="numeric" placeholder="Your answer" value={captchaAnswer} onChange={(e) => setCaptchaAnswer(e.target.value)} />
              </div>
            )}

            {formError && <div className="alert alert-error">{formError}</div>}

            <div className="section-nav-row">
              {hasMultiSections && safeSectionIdx > 0 ? (
                <button type="button" className="btn btn-ghost" onClick={() => setSectionIdx((i) => Math.max(0, i - 1))}>
                  ← Previous Section
                </button>
              ) : <span />}
              {hasMultiSections && !isLastSection ? (
                <button type="button" className="btn btn-primary btn-lg" onClick={nextSection}>
                  Next Section →
                </button>
              ) : (
                <button className="btn btn-primary btn-lg" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit Form'}
                </button>
              )}
            </div>
          </div>
        </form>
      </>
    );
  }

  /* ---------------- classic / minimal / glass / dark / bento / neon / nature / compact ---------------- */
  const renderItems = hasMultiSections ? activeSection.items : fields;
  return wrap(
    <>
      {form.settings.requireSignin && user && (
        <div className="signed-strip">
          Signed in as <b>{user.email}</b>
          <button type="button" className="link-btn" onClick={logout}>Switch account</button>
        </div>
      )}

      <form className="public-card" onSubmit={submit} noValidate>
        <div className="public-accent" />
        {form.headerImageUrl && (
          <img src={form.headerImageUrl} alt={form.title} className="header-img-banner" style={{ marginBottom: 16 }} />
        )}
        <h1>{form.title}</h1>
        {form.description && <p className="public-desc pre-line">{form.description}</p>}

        {hasMultiSections && (
          <div className="section-stepper">
            <span className="section-step-pill">Section {safeSectionIdx + 1} of {sections.length}</span>
            <div className="section-step-bar">
              <div style={{ width: `${Math.round(((safeSectionIdx + 1) / sections.length) * 100)}%` }} />
            </div>
          </div>
        )}

        {hasMultiSections && activeSection.header && (
          <FieldInput formId={id} field={activeSection.header} themeStyle={themeStyleKey} />
        )}

        <div className={themeStyleKey === 'bento' ? 'bento-grid' : 'form-fields-stack'}>
          {renderItems.map((f, i) => (
            <FieldInput
              key={f.id}
              formId={id}
              field={f}
              index={i}
              themeStyle={themeStyleKey}
              value={answers[f.id]}
              onChange={(v) => setAnswer(f.id, v)}
              error={errors[f.id]}
            />
          ))}
        </div>

        {/* honeypot: hidden from people, bots fill it */}
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hp"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />

        {(!hasMultiSections || isLastSection) && form.settings.captcha && (
          <div className="captcha">
            <div className="captcha-q">
              <span>Captcha</span>
              <b>{captcha ? captcha.question : 'Loading…'}</b>
              <button type="button" className="icon-btn" title="New question" onClick={loadCaptcha}>↻</button>
            </div>
            <input
              className="input"
              inputMode="numeric"
              placeholder="Your answer"
              value={captchaAnswer}
              onChange={(e) => setCaptchaAnswer(e.target.value)}
            />
          </div>
        )}

        {formError && <div className="alert alert-error">{formError}</div>}

        {hasMultiSections ? (
          <div className="section-nav-row" style={{ marginTop: 22 }}>
            {safeSectionIdx > 0 ? (
              <button type="button" className="btn btn-ghost" onClick={() => setSectionIdx((i) => Math.max(0, i - 1))}>
                ← Back
              </button>
            ) : <span />}
            {!isLastSection ? (
              <button type="button" className="btn btn-primary btn-lg" onClick={nextSection}>
                Next Section →
              </button>
            ) : (
              <button className="btn btn-primary btn-lg" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            )}
          </div>
        ) : (
          <button className="btn btn-primary btn-lg" disabled={submitting} style={{ marginTop: 18 }}>
            {submitting ? 'Submitting…' : 'Submit'}
          </button>
        )}
      </form>
    </>
  );
}
