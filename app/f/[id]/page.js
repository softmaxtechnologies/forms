'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import AuthPanel from '@/components/AuthPanel';
import FieldInput from '@/components/FieldInput';
import Logo from '@/components/Logo';
import { useAuth } from '@/components/AuthProvider';
import { apiFetch } from '@/lib/api';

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

  // ?embed=1 -> compact layout with transparent background (for iframes)
  useEffect(() => {
    const isEmbed = new URLSearchParams(window.location.search).get('embed') === '1';
    setEmbed(isEmbed);
    document.body.classList.toggle('is-embed', isEmbed);
    return () => document.body.classList.remove('is-embed');
  }, []);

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
  }, [embed, id, form, doneMessage, user]);

  const setAnswer = (fid, value) => {
    setAnswers((a) => ({ ...a, [fid]: value }));
    if (errors[fid]) setErrors((e) => ({ ...e, [fid]: undefined }));
  };

  async function submit(e) {
    e.preventDefault();
    setFormError('');

    const errs = {};
    for (const f of form.fields) {
      const v = answers[f.id];
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
      if (f.required && empty) errs[f.id] = 'This question is required.';
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please answer the highlighted questions.');
      const first = document.querySelector(`[data-qid="${Object.keys(errs)[0]}"]`);
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (form.settings.captcha && !captchaAnswer.trim()) {
      setFormError('Please solve the captcha to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/public/forms/${id}/submit`, {
        method: 'POST',
        body: {
          answers,
          captchaToken: captcha?.token,
          captchaAnswer,
          website: honeypot,
        },
      });
      setDoneMessage(res.message || 'Thanks! Your response has been recorded.');
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err.fields) setErrors(err.fields);
      setFormError(err.message);
      if (form.settings.captcha) loadCaptcha();
    } finally {
      setSubmitting(false);
    }
  }

  function another() {
    setAnswers({});
    setErrors({});
    setFormError('');
    setDoneMessage(null);
    if (form.settings.captcha) loadCaptcha();
  }

  const themeStyle = { '--brand': form?.theme?.color || '#6c4cf5' };
  const wrap = (children) => (
    <div className={`public-page themed ${embed ? 'is-embed' : ''}`} style={themeStyle}>
      <div className="public-inner">
        {children}
        {!embed && (
          <a className="powered" href="/" target="_blank" rel="noreferrer">
            <Logo size={20} text={false} /> Powered by Softmax Forms
          </a>
        )}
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

  /* ---------------- the form ---------------- */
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
        <h1>{form.title}</h1>
        {form.description && <p className="public-desc pre-line">{form.description}</p>}

        {form.fields.map((f) => (
          <FieldInput
            key={f.id}
            field={f}
            value={answers[f.id]}
            onChange={(v) => setAnswer(f.id, v)}
            error={errors[f.id]}
          />
        ))}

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

        {form.settings.captcha && (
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

        <button className="btn btn-primary btn-lg" disabled={submitting}>
          {submitting ? 'Submitting…' : 'Submit'}
        </button>
      </form>
    </>
  );
}
