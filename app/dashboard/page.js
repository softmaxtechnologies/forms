'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Modal from '@/components/Modal';
import AiChatPanel from '@/components/ai/AiChatPanel';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/Toast';
import { apiFetch } from '@/lib/api';
import { TEMPLATES } from '@/lib/templates';
import { formatDate, STORAGE_MODES, DEFAULT_SETTINGS } from '@/lib/shared';

export default function DashboardPage() {
  const { user, profile, activePlan, loading, refreshProfile, approvalStatus } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [forms, setForms] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [template, setTemplate] = useState('blank');
  const [title, setTitle] = useState('');
  const [storageMode, setStorageMode] = useState('sheet');
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [connecting, setConnecting] = useState(false);

  // AI create form
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiStorageMode, setAiStorageMode] = useState('sheet');

  const creatingRef = useRef(false);
  const aiCreatingRef = useRef(false);

  /* ------------------------------------------------------------- auth + approval */
  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (approvalStatus === 'pending') router.replace('/pending');
    else if (approvalStatus === 'rejected') router.replace('/rejected');
  }, [loading, user, approvalStatus, router]);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/forms');
      setForms(res.forms);
    } catch (e) {
      toast(e.message, 'error');
      setForms([]);
    }
  }, [toast]);

  useEffect(() => {
    if (user && approvalStatus === 'approved') {
      setForms(null);
      load();
    }
  }, [user, approvalStatus, load]);

  // Message after returning from Google OAuth (?google=connected|error|scope)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('google');
    if (!status) return;
    const reason = params.get('reason') || '';
    const messages = {
      connected: ['Drive connected ✓ New forms will sync to your drive automatically.', 'success'],
      scope: ['Please tick all permission boxes on the next screen, then try again.', 'error'],
      error: [
        reason === 'access_denied'
          ? 'Drive connection cancelled. Please allow permission to connect.'
          : reason === 'no_refresh_token'
            ? 'Google did not issue offline Drive access. Revoke Softmax Forms in Google Account → Security → Third-party access and try again.'
            : reason
              ? `Could not connect your drive (${reason}). Please try again.`
              : 'Could not connect your drive. Please try again.',
        'error',
      ],
    };
    if (messages[status]) toast(messages[status][0], messages[status][1]);
    if (status === 'connected' && user) refreshProfile();
    window.history.replaceState({}, '', '/dashboard');
  }, [toast, refreshProfile, user]);

  async function connectGoogle() {
    setConnecting(true);
    try {
      const res = await apiFetch('/api/google/auth-url', { method: 'POST' });
      window.location.href = res.url;
    } catch (e) {
      toast(e.message, 'error');
      setConnecting(false);
    }
  }

  async function disconnectGoogle() {
    if (!window.confirm('Disconnect your drive? New responses will stop syncing until you reconnect.')) return;
    try {
      await apiFetch('/api/google/disconnect', { method: 'POST' });
      await refreshProfile();
      toast('Drive disconnected.', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function createForm() {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);

    try {
      const tpl = TEMPLATES.find((t) => t.key === template) || TEMPLATES[0];
      const built = tpl.build();
      const res = await apiFetch('/api/forms', {
        method: 'POST',
        body: {
          ...built,
          title: title.trim() || built.title,
          settings: { ...(built.settings || {}), storageMode },
        },
      });
      if (res.sheetError) toast(res.sheetError, 'error');
      router.push(`/forms/${res.form.id}`);
    } catch (e) {
      toast(e.message, 'error');
      creatingRef.current = false;
      setCreating(false);
    }
  }

  async function createFormWithAi() {
    const prompt = aiPrompt.trim();
    if (!prompt || aiCreatingRef.current) return;
    aiCreatingRef.current = true;
    setAiError('');
    setAiGenerating(true);

    try {
      const gen = await apiFetch('/api/ai/generate-form', {
        method: 'POST',
        body: { prompt },
      });

      const built = gen.form;
      const res = await apiFetch('/api/forms', {
        method: 'POST',
        body: {
          ...built,
          settings: { ...DEFAULT_SETTINGS, storageMode: aiStorageMode },
        },
      });

      if (res.sheetError) toast(res.sheetError, 'error');
      router.push(`/forms/${res.form.id}`);
    } catch (e) {
      setAiError(e.message);
      aiCreatingRef.current = false;
      setAiGenerating(false);
    }
  }

  async function deleteForm() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/forms/${toDelete.id}`, { method: 'DELETE' });
      setForms((list) => list.filter((f) => f.id !== toDelete.id));
      toast('Form deleted.', 'success');
      setToDelete(null);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function copyLink(id) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/f/${id}`);
      toast('Form link copied!', 'success');
    } catch {
      toast('Could not copy. Open the form and copy the link from the address bar.', 'error');
    }
  }

  async function shareForm(f) {
    const url = `${window.location.origin}/f/${f.id}`;
    const text = `Please fill out "${f.title || 'this form'}": ${url}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: f.title || 'Softmax Form', text, url });
        return;
      } catch {
        /* fallback */
      }
    }
    copyLink(f.id);
  }

  /* ------------------------------------------------------------- render gates */
  if (loading || !user || approvalStatus === 'loading') {
    return (
      <>
        <Navbar variant="app" />
        <div className="center-screen">
          <div className="spinner" />
        </div>
      </>
    );
  }

  // If not approved yet, don't flash the dashboard — the useEffect above will redirect.
  if (approvalStatus !== 'approved') {
    return (
      <>
        <Navbar variant="app" />
        <div className="center-screen">
          <div className="spinner" />
        </div>
      </>
    );
  }

  const totalResponses = (forms || []).reduce((sum, f) => sum + (f.responseCount || 0), 0);
  const firstName = (profile?.name || user.displayName || 'there').split(' ')[0];
  const canCreate = !!(profile?.isAdmin || activePlan?.features?.canCreateForms);
  const canAi = !!(profile?.isAdmin || activePlan?.features?.canUseAi);
  const canCloud = !!(profile?.isAdmin || activePlan?.features?.canUseCloudStorage);
  const maxForms = profile?.isAdmin ? -1 : (activePlan?.features?.maxForms ?? 0);
  const withinFormLimit = maxForms < 0 || (forms?.length || 0) < maxForms;

  return (
    <>
      <Navbar variant="app" />
      <main className="container page">
        {!canCreate && (
          <div className="banner banner-warn" style={{ marginBottom: 18 }}>
            <div className="banner-icon">🔒</div>
            <div className="banner-text">
              <b>Your {activePlan?.name || 'Free'} plan has form creation locked.</b>
              <span>
                Upgrade to Silver (₹300/mo), Gold (₹500/mo), or Platinum (₹1200/mo) via QR payment to unlock forms.
              </span>
            </div>
            <Link className="btn btn-primary" href="/plans">
              View Plans &amp; Upgrade
            </Link>
          </div>
        )}
        <div className="page-head">
          <div>
            <h1>Hi {firstName} 👋</h1>
            <p className="muted">Create forms, share them, and save responses in Local Storage.</p>
          </div>
          <div className="btn-row">
            <button
              className="btn btn-ghost btn-lg"
              onClick={() => {
                if (!canCreate) {
                  toast('Your current plan has form creation locked.', 'info');
                  router.push('/plans');
                  return;
                }
                if (!withinFormLimit) {
                  toast(`Your ${activePlan?.name || 'current'} plan allows up to ${maxForms} forms.`, 'info');
                  router.push('/plans');
                  return;
                }
                if (!canAi) {
                  toast('Upgrade your plan to use Softmax AI Form Builder.', 'info');
                  router.push('/plans');
                  return;
                }
                setAiPrompt('');
                setAiError('');
                setAiStorageMode('sheet');
                setAiOpen(true);
              }}
            >
              ✨ Create with AI{!canAi ? ' 🔒' : ''}
            </button>
            <button
              className="btn btn-primary btn-lg"
              onClick={() => {
                if (!canCreate) {
                  router.push('/plans');
                  return;
                }
                if (!withinFormLimit) {
                  toast(`Your ${activePlan?.name || 'current'} plan allows up to ${maxForms} forms. Upgrade for more.`, 'info');
                  router.push('/plans');
                  return;
                }
                setTitle('');
                setTemplate('blank');
                setStorageMode('sheet');
                setNewOpen(true);
              }}
            >
              + New form
            </button>
          </div>
        </div>

        {profile && !profile.googleConnected && (
          <div className="banner banner-ok">
            <div className="banner-icon">💾</div>
            <div className="banner-text">
              <b>Local Storage &amp; Direct Export Ready</b>
              <span>
                Your forms and responses save automatically without requiring Google Drive login.
              </span>
            </div>
            {(profile?.isAdmin || activePlan?.features?.canUseLocalStorageSync) && (
              <button className="btn btn-ghost btn-sm" onClick={connectGoogle} disabled={connecting}>
                {connecting ? 'Opening…' : 'Connect Local Drive (Optional)'}
              </button>
            )}
          </div>
        )}
        {profile?.googleConnected && (
          <div className="banner banner-ok">
            <div className="banner-icon">✅</div>
            <div className="banner-text">
              <b>Your drive is connected</b>
              <span>
                {profile.googleEmail || 'Your account'} — new forms will sync to your drive automatically.
              </span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={disconnectGoogle}>
              Disconnect
            </button>
          </div>
        )}

        <div className="stats">
          <div className="stat">
            <span>Forms</span>
            <b>{forms ? forms.length : '–'}</b>
          </div>
          <div className="stat">
            <span>Total responses</span>
            <b>{forms ? totalResponses : '–'}</b>
          </div>
          <div className="stat">
            <span>Synced to drive</span>
            <b>{forms ? forms.filter((f) => f.sheetUrl).length : '–'}</b>
          </div>
        </div>

        <h2 className="section-title">Your forms</h2>

        {forms === null ? (
          <div className="form-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="form-card skeleton" />
            ))}
          </div>
        ) : forms.length === 0 ? (
          <div className="empty">
            <div className="empty-icon">📝</div>
            <h3>No forms yet</h3>
            <p className="muted">Create your first form from a template, or let AI build one for you.</p>
            <div className="btn-row">
              <button className="btn btn-primary" onClick={() => setNewOpen(true)}>
                + Create a form
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setAiPrompt('');
                  setAiError('');
                  setAiOpen(true);
                }}
              >
                ✨ Create with AI
              </button>
            </div>
          </div>
        ) : (
          <div className="form-grid">
            {forms.map((f) => (
              <div className="form-card" key={f.id}>
                <Link href={`/forms/${f.id}`} className="form-card-main">
                  <div className="form-card-top">
                    <span className={`badge ${f.acceptResponses ? 'badge-ok' : 'badge-off'}`}>
                      {f.acceptResponses ? 'Accepting responses' : 'Closed'}
                    </span>
                    {f.requireSignin && <span className="badge">Sign-in</span>}
                  </div>
                  <h3>{f.title}</h3>
                  <p className="muted clamp">{f.description || 'No description'}</p>
                </Link>
                <div className="form-card-foot">
                  <div className="form-card-meta">
                    <b>{f.responseCount}</b> responses · <span className="muted">{formatDate(f.updatedAt)}</span>
                  </div>
                  <div className="row-actions">
                    <button className="icon-btn" title="Copy link" onClick={() => copyLink(f.id)}>
                      🔗
                    </button>
                    <a
                      className="icon-btn"
                      title="Share on WhatsApp"
                      href={`https://wa.me/?text=${encodeURIComponent(`Please fill out "${f.title || 'this form'}": ${typeof window !== 'undefined' ? `${window.location.origin}/f/${f.id}` : ''}`)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      💬
                    </a>
                    <button className="icon-btn" title="Share anywhere" onClick={() => shareForm(f)}>
                      📤
                    </button>
                    <a className="icon-btn" title="Open form" href={`/f/${f.id}`} target="_blank" rel="noreferrer">
                      ↗
                    </a>
                    {f.sheetUrl && (
                      <a
                        className="icon-btn"
                        title="Open spreadsheet"
                        href={f.sheetUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        📗
                      </a>
                    )}
                    <button className="icon-btn danger" title="Delete" onClick={() => setToDelete(f)}>
                      🗑
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Manual create */}
      <Modal
        open={newOpen}
        onClose={() => !creating && setNewOpen(false)}
        title="Create a new form"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setNewOpen(false)} disabled={creating}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={createForm} disabled={creating}>
              {creating ? 'Creating…' : 'Create form'}
            </button>
          </>
        }
      >
        <label className="field">
          <span className="label">Form title (optional)</span>
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Customer feedback"
            autoFocus
          />
        </label>

        <span className="label">Where should responses live?</span>
        <div className="tpl-grid">
          {STORAGE_MODES.map((m) => {
            const lockedCloud = m.value === 'firestore' && !canCloud;
            return (
              <button
                type="button"
                key={m.value}
                className={`tpl ${storageMode === m.value ? 'on' : ''}`}
                style={lockedCloud ? { opacity: 0.72 } : undefined}
                onClick={() => {
                  if (lockedCloud) {
                    toast('Cloud Storage save requires an upgraded plan. Local Storage is active by default.', 'info');
                    return;
                  }
                  setStorageMode(m.value);
                }}
              >
                <span className="tpl-emoji">{lockedCloud ? '🔒' : m.icon}</span>
                <b>{m.label}{lockedCloud ? ' (Plan)' : ''}</b>
                <small>{m.desc}</small>
              </button>
            );
          })}
        </div>

        <span className="label" style={{ marginTop: 18 }}>
          Start from
        </span>
        <div className="tpl-grid">
          {TEMPLATES.map((t) => (
            <button
              type="button"
              key={t.key}
              className={`tpl ${template === t.key ? 'on' : ''}`}
              onClick={() => setTemplate(t.key)}
            >
              <span className="tpl-emoji">{t.emoji}</span>
              <b>{t.name}</b>
              <small>{t.description}</small>
            </button>
          ))}
        </div>
      </Modal>

      {/* AI create */}
      <Modal
        open={aiOpen}
        onClose={() => !aiGenerating && setAiOpen(false)}
        title="✨ Create a form with AI"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setAiOpen(false)} disabled={aiGenerating}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={createFormWithAi}
              disabled={aiGenerating || !aiPrompt.trim()}
            >
              {aiGenerating ? 'Generating…' : 'Generate & create form'}
            </button>
          </>
        }
      >
        <p className="muted" style={{ marginBottom: 12 }}>
          Describe the form you want. Example:{' '}
          <em>"A customer feedback form with name, email, star rating, and a comment box."</em>
        </p>
        <textarea
          className="textarea"
          rows={4}
          value={aiPrompt}
          onChange={(e) => setAiPrompt(e.target.value)}
          placeholder="Describe your form…"
          autoFocus
          disabled={aiGenerating}
        />

        <span className="label" style={{ marginTop: 16 }}>
          Where should responses live?
        </span>
        <div className="tpl-grid">
          {STORAGE_MODES.map((m) => {
            const lockedCloud = m.value === 'firestore' && !canCloud;
            return (
              <button
                type="button"
                key={m.value}
                className={`tpl ${aiStorageMode === m.value ? 'on' : ''}`}
                style={lockedCloud ? { opacity: 0.72 } : undefined}
                onClick={() => {
                  if (lockedCloud) {
                    toast('Cloud Storage save requires an upgraded plan. Local Storage is active by default.', 'info');
                    return;
                  }
                  setAiStorageMode(m.value);
                }}
                disabled={aiGenerating}
              >
                <span className="tpl-emoji">{lockedCloud ? '🔒' : m.icon}</span>
                <b>{m.label}{lockedCloud ? ' (Plan)' : ''}</b>
                <small>{m.desc}</small>
              </button>
            );
          })}
        </div>

        {aiError && (
          <div className="alert alert-error" style={{ marginTop: 12 }}>
            {aiError}
          </div>
        )}
        {aiGenerating && (
          <p className="muted" style={{ marginTop: 12, fontSize: 13 }}>
            AI is designing your form. This usually takes 5–15 seconds.
          </p>
        )}
      </Modal>

      {/* Delete */}
      <Modal
        open={!!toDelete}
        onClose={() => !deleting && setToDelete(null)}
        title="Delete this form?"
        width={460}
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setToDelete(null)} disabled={deleting}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={deleteForm} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete form'}
            </button>
          </>
        }
      >
        <p>
          <b>{toDelete?.title}</b> and its stored responses will be deleted permanently. Any spreadsheet in
          your drive stays there — remove it there if you don&apos;t need it.
        </p>
      </Modal>

      <AiChatPanel formId={null} title="Softmax AI" placeholder="Ask about your forms…" />
    </>
  );
}