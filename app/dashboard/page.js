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
  const { user, profile, loading, refreshProfile } = useAuth();
  const router = useRouter();
  const toast = useToast();

  const [forms, setForms] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [template, setTemplate] = useState('blank');
  const [title, setTitle] = useState('');
  const [storageMode, setStorageMode] = useState('firestore');
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [connecting, setConnecting] = useState(false);

  // AI create form
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiStorageMode, setAiStorageMode] = useState('firestore');

  // Guard: prevents double form creation
  const creatingRef = useRef(false);
  const aiCreatingRef = useRef(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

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
    if (user) {
      setForms(null);
      load();
    }
  }, [user, load]);

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('google');
    if (!status) return;
    const messages = {
      connected: ['Google Drive connected ✓ New forms will get a Google Sheet automatically.', 'success'],
      scope: ['Please tick ALL permission boxes on the Google screen, then try again.', 'error'],
      error: ['Could not connect Google Drive. Please try again.', 'error'],
    };
    if (messages[status]) toast(messages[status][0], messages[status][1]);
    window.history.replaceState({}, '', '/dashboard');
  }, [toast]);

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
    if (!window.confirm('Disconnect Google Drive? New responses will stop going to your sheets until you reconnect.')) return;
    try {
      await apiFetch('/api/google/disconnect', { method: 'POST' });
      await refreshProfile();
      toast('Google Drive disconnected.', 'success');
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
      if (res.sheetError) toast(`Form created, but the Google Sheet failed: ${res.sheetError}`, 'error');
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
      // 1. AI generate form schema
      const gen = await apiFetch('/api/ai/generate-form', {
        method: 'POST',
        body: { prompt },
      });

      // 2. Create the form
      const built = gen.form;
      const res = await apiFetch('/api/forms', {
        method: 'POST',
        body: {
          ...built,
          settings: { ...DEFAULT_SETTINGS, storageMode: aiStorageMode },
        },
      });

      if (res.sheetError) toast(`Form created, but Google Sheet failed: ${res.sheetError}`, 'error');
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

  if (loading || !user) {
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

  return (
    <>
      <Navbar variant="app" />
      <main className="container page">
        <div className="page-head">
          <div>
            <h1>Hi {firstName} 👋</h1>
            <p className="muted">Create forms, share them, and watch the responses roll into your Google Sheet.</p>
          </div>
          <div className="btn-row">
            <button
              className="btn btn-ghost btn-lg"
              onClick={() => {
                setAiPrompt('');
                setAiError('');
                setAiStorageMode('firestore');
                setAiOpen(true);
              }}
            >
              ✨ Create with AI
            </button>
            <button
              className="btn btn-primary btn-lg"
              onClick={() => {
                setTitle('');
                setTemplate('blank');
                setStorageMode('firestore');
                setNewOpen(true);
              }}
            >
              + New form
            </button>
          </div>
        </div>

        {profile && !profile.googleConnected && (
          <div className="banner banner-warn">
            <div className="banner-icon">📗</div>
            <div className="banner-text">
              <b>Connect Google Drive to get a Google Sheet for every form.</b>
              <span>Without it your responses are still saved here, but they will not appear in a spreadsheet.</span>
            </div>
            <button className="btn btn-primary" onClick={connectGoogle} disabled={connecting}>
              {connecting ? 'Opening Google…' : 'Connect Google Drive'}
            </button>
          </div>
        )}
        {profile?.googleConnected && (
          <div className="banner banner-ok">
            <div className="banner-icon">✅</div>
            <div className="banner-text">
              <b>Google Drive connected</b>
              <span>{profile.googleEmail || 'Your Google account'} — new forms get their own Google Sheet.</span>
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
            <span>Google Sheets</span>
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
                    <span className="badge">{f.storageMode === 'sheet' ? '📗 Sheet only' : '☁️ Firestore'}</span>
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
                    <a className="icon-btn" title="Open form" href={`/f/${f.id}`} target="_blank" rel="noreferrer">
                      ↗
                    </a>
                    {f.sheetUrl && (
                      <a className="icon-btn" title="Open Google Sheet" href={f.sheetUrl} target="_blank" rel="noreferrer">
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

      {/* ==================== MANUAL CREATE FORM MODAL ==================== */}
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

        <span className="label">Where to store responses?</span>
        <div className="tpl-grid">
          {STORAGE_MODES.map((m) => (
            <button
              type="button"
              key={m.value}
              className={`tpl ${storageMode === m.value ? 'on' : ''}`}
              onClick={() => setStorageMode(m.value)}
            >
              <span className="tpl-emoji">{m.value === 'sheet' ? '📗' : '☁️'}</span>
              <b>{m.label}</b>
              <small>{m.desc}</small>
            </button>
          ))}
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

      {/* ==================== AI CREATE FORM MODAL ==================== */}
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
          Where to store responses?
        </span>
        <div className="tpl-grid">
          {STORAGE_MODES.map((m) => (
            <button
              type="button"
              key={m.value}
              className={`tpl ${aiStorageMode === m.value ? 'on' : ''}`}
              onClick={() => setAiStorageMode(m.value)}
              disabled={aiGenerating}
            >
              <span className="tpl-emoji">{m.value === 'sheet' ? '📗' : '☁️'}</span>
              <b>{m.label}</b>
              <small>{m.desc}</small>
            </button>
          ))}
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

      {/* ==================== DELETE MODAL ==================== */}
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
          <b>{toDelete?.title}</b> and its stored responses will be deleted permanently. Its Google Sheet
          stays in your Drive — delete it there if you do not need it.
        </p>
      </Modal>

      {/* ==================== UNIVERSAL AI CHAT ==================== */}
      <AiChatPanel formId={null} title="Softmax AI" placeholder="Ask about your forms…" />
    </>
  );
}









// 'use client';
// import { useCallback, useEffect, useState } from 'react';
// import Link from 'next/link';
// import { useRouter } from 'next/navigation';
// import Navbar from '@/components/Navbar';
// import Modal from '@/components/Modal';
// import { useAuth } from '@/components/AuthProvider';
// import { useToast } from '@/components/Toast';
// import { apiFetch } from '@/lib/api';
// import { TEMPLATES } from '@/lib/templates';
// import { formatDate, STORAGE_MODES } from '@/lib/shared';

// export default function DashboardPage() {
//   const { user, profile, loading, refreshProfile } = useAuth();
//   const router = useRouter();
//   const toast = useToast();

//   const [forms, setForms] = useState(null);
//   const [newOpen, setNewOpen] = useState(false);
//   const [template, setTemplate] = useState('blank');
//   const [title, setTitle] = useState('');
//   const [storageMode, setStorageMode] = useState('firestore');
//   const [creating, setCreating] = useState(false);
//   const [toDelete, setToDelete] = useState(null);
//   const [deleting, setDeleting] = useState(false);
//   const [connecting, setConnecting] = useState(false);

//   useEffect(() => {
//     if (!loading && !user) router.replace('/login');
//   }, [loading, user, router]);

//   const load = useCallback(async () => {
//     try {
//       const res = await apiFetch('/api/forms');
//       setForms(res.forms);
//     } catch (e) {
//       toast(e.message, 'error');
//       setForms([]);
//     }
//   }, [toast]);

//   useEffect(() => {
//     if (user) load();
//   }, [user, load]);

//   useEffect(() => {
//     const status = new URLSearchParams(window.location.search).get('google');
//     if (!status) return;
//     const messages = {
//       connected: ['Google Drive connected ✓ New forms will get a Google Sheet automatically.', 'success'],
//       scope: ['Please tick ALL permission boxes on the Google screen, then try again.', 'error'],
//       error: ['Could not connect Google Drive. Please try again.', 'error'],
//     };
//     if (messages[status]) toast(messages[status][0], messages[status][1]);
//     window.history.replaceState({}, '', '/dashboard');
//   }, [toast]);

//   async function connectGoogle() {
//     setConnecting(true);
//     try {
//       const res = await apiFetch('/api/google/auth-url', { method: 'POST' });
//       window.location.href = res.url;
//     } catch (e) {
//       toast(e.message, 'error');
//       setConnecting(false);
//     }
//   }

//   async function disconnectGoogle() {
//     if (!window.confirm('Disconnect Google Drive? New responses will stop going to your sheets until you reconnect.')) return;
//     try {
//       await apiFetch('/api/google/disconnect', { method: 'POST' });
//       await refreshProfile();
//       toast('Google Drive disconnected.', 'success');
//     } catch (e) {
//       toast(e.message, 'error');
//     }
//   }

//   async function createForm() {
//     setCreating(true);
//     try {
//       const tpl = TEMPLATES.find((t) => t.key === template) || TEMPLATES[0];
//       const built = tpl.build();
//       const res = await apiFetch('/api/forms', {
//         method: 'POST',
//         body: {
//           ...built,
//           title: title.trim() || built.title,
//           settings: { ...built.settings, storageMode },
//         },
//       });
//       if (res.sheetError) toast(`Form created, but the Google Sheet failed: ${res.sheetError}`, 'error');
//       router.push(`/forms/${res.form.id}`);
//     } catch (e) {
//       toast(e.message, 'error');
//       setCreating(false);
//     }
//   }

//   async function deleteForm() {
//     if (!toDelete) return;
//     setDeleting(true);
//     try {
//       await apiFetch(`/api/forms/${toDelete.id}`, { method: 'DELETE' });
//       setForms((list) => list.filter((f) => f.id !== toDelete.id));
//       toast('Form deleted.', 'success');
//       setToDelete(null);
//     } catch (e) {
//       toast(e.message, 'error');
//     } finally {
//       setDeleting(false);
//     }
//   }

//   async function copyLink(id) {
//     try {
//       await navigator.clipboard.writeText(`${window.location.origin}/f/${id}`);
//       toast('Form link copied!', 'success');
//     } catch {
//       toast('Could not copy. Open the form and copy the link from the address bar.', 'error');
//     }
//   }

//   if (loading || !user) {
//     return (
//       <>
//         <Navbar variant="app" />
//         <div className="center-screen"><div className="spinner" /></div>
//       </>
//     );
//   }

//   const totalResponses = (forms || []).reduce((sum, f) => sum + (f.responseCount || 0), 0);
//   const firstName = (profile?.name || user.displayName || 'there').split(' ')[0];

//   return (
//     <>
//       <Navbar variant="app" />
//       <main className="container page">
//         <div className="page-head">
//           <div>
//             <h1>Hi {firstName} 👋</h1>
//             <p className="muted">Create forms, share them, and watch the responses roll into your Google Sheet.</p>
//           </div>
//           <button className="btn btn-primary btn-lg" onClick={() => { setTitle(''); setTemplate('blank'); setStorageMode('firestore'); setNewOpen(true); }}>
//             + New form
//           </button>
//         </div>

//         {profile && !profile.googleConnected && (
//           <div className="banner banner-warn">
//             <div className="banner-icon">📗</div>
//             <div className="banner-text">
//               <b>Connect Google Drive to get a Google Sheet for every form.</b>
//               <span>Without it your responses are still saved here, but they will not appear in a spreadsheet.</span>
//             </div>
//             <button className="btn btn-primary" onClick={connectGoogle} disabled={connecting}>
//               {connecting ? 'Opening Google…' : 'Connect Google Drive'}
//             </button>
//           </div>
//         )}
//         {profile?.googleConnected && (
//           <div className="banner banner-ok">
//             <div className="banner-icon">✅</div>
//             <div className="banner-text">
//               <b>Google Drive connected</b>
//               <span>{profile.googleEmail || 'Your Google account'} — new forms get their own Google Sheet.</span>
//             </div>
//             <button className="btn btn-ghost btn-sm" onClick={disconnectGoogle}>Disconnect</button>
//           </div>
//         )}

//         <div className="stats">
//           <div className="stat"><span>Forms</span><b>{forms ? forms.length : '–'}</b></div>
//           <div className="stat"><span>Total responses</span><b>{forms ? totalResponses : '–'}</b></div>
//           <div className="stat"><span>Google Sheets</span><b>{forms ? forms.filter((f) => f.sheetUrl).length : '–'}</b></div>
//         </div>

//         <h2 className="section-title">Your forms</h2>

//         {forms === null ? (
//           <div className="form-grid">
//             {[1, 2, 3].map((i) => <div key={i} className="form-card skeleton" />)}
//           </div>
//         ) : forms.length === 0 ? (
//           <div className="empty">
//             <div className="empty-icon">📝</div>
//             <h3>No forms yet</h3>
//             <p className="muted">Create your first form from a template or start with a blank one.</p>
//             <button className="btn btn-primary" onClick={() => setNewOpen(true)}>+ Create a form</button>
//           </div>
//         ) : (
//           <div className="form-grid">
//             {forms.map((f) => (
//               <div className="form-card" key={f.id}>
//                 <Link href={`/forms/${f.id}`} className="form-card-main">
//                   <div className="form-card-top">
//                     <span className={`badge ${f.acceptResponses ? 'badge-ok' : 'badge-off'}`}>
//                       {f.acceptResponses ? 'Accepting responses' : 'Closed'}
//                     </span>
//                     {f.requireSignin && <span className="badge">Sign-in</span>}
//                     <span className="badge">{f.storageMode === 'sheet' ? '📗 Sheet only' : '☁️ Firestore'}</span>
//                   </div>
//                   <h3>{f.title}</h3>
//                   <p className="muted clamp">{f.description || 'No description'}</p>
//                 </Link>
//                 <div className="form-card-foot">
//                   <div className="form-card-meta">
//                     <b>{f.responseCount}</b> responses · <span className="muted">{formatDate(f.updatedAt)}</span>
//                   </div>
//                   <div className="row-actions">
//                     <button className="icon-btn" title="Copy link" onClick={() => copyLink(f.id)}>🔗</button>
//                     <a className="icon-btn" title="Open form" href={`/f/${f.id}`} target="_blank" rel="noreferrer">↗</a>
//                     {f.sheetUrl && (
//                       <a className="icon-btn" title="Open Google Sheet" href={f.sheetUrl} target="_blank" rel="noreferrer">📗</a>
//                     )}
//                     <button className="icon-btn danger" title="Delete" onClick={() => setToDelete(f)}>🗑</button>
//                   </div>
//                 </div>
//               </div>
//             ))}
//           </div>
//         )}
//       </main>

//       <Modal
//         open={newOpen}
//         onClose={() => !creating && setNewOpen(false)}
//         title="Create a new form"
//         footer={
//           <>
//             <button className="btn btn-ghost" onClick={() => setNewOpen(false)} disabled={creating}>Cancel</button>
//             <button className="btn btn-primary" onClick={createForm} disabled={creating}>
//               {creating ? 'Creating…' : 'Create form'}
//             </button>
//           </>
//         }
//       >
//         <label className="field">
//           <span className="label">Form title (optional)</span>
//           <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Customer feedback" autoFocus />
//         </label>

//         <span className="label">Where to store responses?</span>
//         <div className="tpl-grid">
//           {STORAGE_MODES.map((m) => (
//             <button
//               type="button"
//               key={m.value}
//               className={`tpl ${storageMode === m.value ? 'on' : ''}`}
//               onClick={() => setStorageMode(m.value)}
//             >
//               <span className="tpl-emoji">{m.value === 'sheet' ? '📗' : '☁️'}</span>
//               <b>{m.label}</b>
//               <small>{m.desc}</small>
//             </button>
//           ))}
//         </div>

//         <span className="label" style={{ marginTop: 18 }}>Start from</span>
//         <div className="tpl-grid">
//           {TEMPLATES.map((t) => (
//             <button
//               type="button"
//               key={t.key}
//               className={`tpl ${template === t.key ? 'on' : ''}`}
//               onClick={() => setTemplate(t.key)}
//             >
//               <span className="tpl-emoji">{t.emoji}</span>
//               <b>{t.name}</b>
//               <small>{t.description}</small>
//             </button>
//           ))}
//         </div>
//       </Modal>

//       <Modal
//         open={!!toDelete}
//         onClose={() => !deleting && setToDelete(null)}
//         title="Delete this form?"
//         width={460}
//         footer={
//           <>
//             <button className="btn btn-ghost" onClick={() => setToDelete(null)} disabled={deleting}>Cancel</button>
//             <button className="btn btn-danger" onClick={deleteForm} disabled={deleting}>
//               {deleting ? 'Deleting…' : 'Delete form'}
//             </button>
//           </>
//         }
//       >
//         <p>
//           <b>{toDelete?.title}</b> and its stored responses will be deleted permanently.
//           Its Google Sheet stays in your Drive — delete it there if you do not need it.
//         </p>
//       </Modal>
//     </>
//   );
// }



// // 'use client';
// // import { useCallback, useEffect, useState } from 'react';
// // import Link from 'next/link';
// // import { useRouter } from 'next/navigation';
// // import Navbar from '@/components/Navbar';
// // import Modal from '@/components/Modal';
// // import { useAuth } from '@/components/AuthProvider';
// // import { useToast } from '@/components/Toast';
// // import { apiFetch } from '@/lib/api';
// // import { TEMPLATES } from '@/lib/templates';
// // import { formatDate } from '@/lib/shared';

// // export default function DashboardPage() {
// //   const { user, profile, loading, refreshProfile } = useAuth();
// //   const router = useRouter();
// //   const toast = useToast();

// //   const [forms, setForms] = useState(null);
// //   const [newOpen, setNewOpen] = useState(false);
// //   const [template, setTemplate] = useState('blank');
// //   const [title, setTitle] = useState('');
// //   const [creating, setCreating] = useState(false);
// //   const [toDelete, setToDelete] = useState(null);
// //   const [deleting, setDeleting] = useState(false);
// //   const [connecting, setConnecting] = useState(false);

// //   useEffect(() => {
// //     if (!loading && !user) router.replace('/login');
// //   }, [loading, user, router]);

// //   const load = useCallback(async () => {
// //     try {
// //       const res = await apiFetch('/api/forms');
// //       setForms(res.forms);
// //     } catch (e) {
// //       toast(e.message, 'error');
// //       setForms([]);
// //     }
// //   }, [toast]);

// //   useEffect(() => {
// //     if (user) load();
// //   }, [user, load]);

// //   // Message after coming back from the Google consent screen (?google=connected|error|scope)
// //   useEffect(() => {
// //     const status = new URLSearchParams(window.location.search).get('google');
// //     if (!status) return;
// //     const messages = {
// //       connected: ['Google Drive connected ✓ New forms will get a Google Sheet automatically.', 'success'],
// //       scope: ['Please tick ALL permission boxes on the Google screen, then try again.', 'error'],
// //       error: ['Could not connect Google Drive. Please try again.', 'error'],
// //     };
// //     if (messages[status]) toast(messages[status][0], messages[status][1]);
// //     window.history.replaceState({}, '', '/dashboard');
// //   }, [toast]);

// //   async function connectGoogle() {
// //     setConnecting(true);
// //     try {
// //       const res = await apiFetch('/api/google/auth-url', { method: 'POST' });
// //       window.location.href = res.url;
// //     } catch (e) {
// //       toast(e.message, 'error');
// //       setConnecting(false);
// //     }
// //   }

// //   async function disconnectGoogle() {
// //     if (!window.confirm('Disconnect Google Drive? New responses will stop going to your sheets until you reconnect.')) return;
// //     try {
// //       await apiFetch('/api/google/disconnect', { method: 'POST' });
// //       await refreshProfile();
// //       toast('Google Drive disconnected.', 'success');
// //     } catch (e) {
// //       toast(e.message, 'error');
// //     }
// //   }

// //   async function createForm() {
// //     setCreating(true);
// //     try {
// //       const tpl = TEMPLATES.find((t) => t.key === template) || TEMPLATES[0];
// //       const built = tpl.build();
// //       const res = await apiFetch('/api/forms', {
// //         method: 'POST',
// //         body: { ...built, title: title.trim() || built.title },
// //       });
// //       if (res.sheetError) toast(`Form created, but the Google Sheet failed: ${res.sheetError}`, 'error');
// //       router.push(`/forms/${res.form.id}`);
// //     } catch (e) {
// //       toast(e.message, 'error');
// //       setCreating(false);
// //     }
// //   }

// //   async function deleteForm() {
// //     if (!toDelete) return;
// //     setDeleting(true);
// //     try {
// //       await apiFetch(`/api/forms/${toDelete.id}`, { method: 'DELETE' });
// //       setForms((list) => list.filter((f) => f.id !== toDelete.id));
// //       toast('Form deleted.', 'success');
// //       setToDelete(null);
// //     } catch (e) {
// //       toast(e.message, 'error');
// //     } finally {
// //       setDeleting(false);
// //     }
// //   }

// //   async function copyLink(id) {
// //     try {
// //       await navigator.clipboard.writeText(`${window.location.origin}/f/${id}`);
// //       toast('Form link copied!', 'success');
// //     } catch {
// //       toast('Could not copy. Open the form and copy the link from the address bar.', 'error');
// //     }
// //   }

// //   if (loading || !user) {
// //     return (
// //       <>
// //         <Navbar variant="app" />
// //         <div className="center-screen"><div className="spinner" /></div>
// //       </>
// //     );
// //   }

// //   const totalResponses = (forms || []).reduce((sum, f) => sum + (f.responseCount || 0), 0);
// //   const firstName = (profile?.name || user.displayName || 'there').split(' ')[0];

// //   return (
// //     <>
// //       <Navbar variant="app" />
// //       <main className="container page">
// //         <div className="page-head">
// //           <div>
// //             <h1>Hi {firstName} 👋</h1>
// //             <p className="muted">Create forms, share them, and watch the responses roll into your Google Sheet.</p>
// //           </div>
// //           <button className="btn btn-primary btn-lg" onClick={() => { setTitle(''); setTemplate('blank'); setNewOpen(true); }}>
// //             + New form
// //           </button>
// //         </div>

// //         {/* Google Drive connection */}
// //         {profile && !profile.googleConnected && (
// //           <div className="banner banner-warn">
// //             <div className="banner-icon">📗</div>
// //             <div className="banner-text">
// //               <b>Connect Google Drive to get a Google Sheet for every form.</b>
// //               <span>Without it your responses are still saved here, but they will not appear in a spreadsheet.</span>
// //             </div>
// //             <button className="btn btn-primary" onClick={connectGoogle} disabled={connecting}>
// //               {connecting ? 'Opening Google…' : 'Connect Google Drive'}
// //             </button>
// //           </div>
// //         )}
// //         {profile?.googleConnected && (
// //           <div className="banner banner-ok">
// //             <div className="banner-icon">✅</div>
// //             <div className="banner-text">
// //               <b>Google Drive connected</b>
// //               <span>{profile.googleEmail || 'Your Google account'} — new forms get their own Google Sheet.</span>
// //             </div>
// //             <button className="btn btn-ghost btn-sm" onClick={disconnectGoogle}>Disconnect</button>
// //           </div>
// //         )}

// //         <div className="stats">
// //           <div className="stat"><span>Forms</span><b>{forms ? forms.length : '–'}</b></div>
// //           <div className="stat"><span>Total responses</span><b>{forms ? totalResponses : '–'}</b></div>
// //           <div className="stat"><span>Google Sheets</span><b>{forms ? forms.filter((f) => f.sheetUrl).length : '–'}</b></div>
// //         </div>

// //         <h2 className="section-title">Your forms</h2>

// //         {forms === null ? (
// //           <div className="form-grid">
// //             {[1, 2, 3].map((i) => <div key={i} className="form-card skeleton" />)}
// //           </div>
// //         ) : forms.length === 0 ? (
// //           <div className="empty">
// //             <div className="empty-icon">📝</div>
// //             <h3>No forms yet</h3>
// //             <p className="muted">Create your first form from a template or start with a blank one.</p>
// //             <button className="btn btn-primary" onClick={() => setNewOpen(true)}>+ Create a form</button>
// //           </div>
// //         ) : (
// //           <div className="form-grid">
// //             {forms.map((f) => (
// //               <div className="form-card" key={f.id}>
// //                 <Link href={`/forms/${f.id}`} className="form-card-main">
// //                   <div className="form-card-top">
// //                     <span className={`badge ${f.acceptResponses ? 'badge-ok' : 'badge-off'}`}>
// //                       {f.acceptResponses ? 'Accepting responses' : 'Closed'}
// //                     </span>
// //                     {f.requireSignin && <span className="badge">Sign-in</span>}
// //                   </div>
// //                   <h3>{f.title}</h3>
// //                   <p className="muted clamp">{f.description || 'No description'}</p>
// //                 </Link>
// //                 <div className="form-card-foot">
// //                   <div className="form-card-meta">
// //                     <b>{f.responseCount}</b> responses · <span className="muted">{formatDate(f.updatedAt)}</span>
// //                   </div>
// //                   <div className="row-actions">
// //                     <button className="icon-btn" title="Copy link" onClick={() => copyLink(f.id)}>🔗</button>
// //                     <a className="icon-btn" title="Open form" href={`/f/${f.id}`} target="_blank" rel="noreferrer">↗</a>
// //                     {f.sheetUrl && (
// //                       <a className="icon-btn" title="Open Google Sheet" href={f.sheetUrl} target="_blank" rel="noreferrer">📗</a>
// //                     )}
// //                     <button className="icon-btn danger" title="Delete" onClick={() => setToDelete(f)}>🗑</button>
// //                   </div>
// //                 </div>
// //               </div>
// //             ))}
// //           </div>
// //         )}
// //       </main>

// //       {/* New form modal */}
// //       <Modal
// //         open={newOpen}
// //         onClose={() => !creating && setNewOpen(false)}
// //         title="Create a new form"
// //         footer={
// //           <>
// //             <button className="btn btn-ghost" onClick={() => setNewOpen(false)} disabled={creating}>Cancel</button>
// //             <button className="btn btn-primary" onClick={createForm} disabled={creating}>
// //               {creating ? 'Creating…' : 'Create form'}
// //             </button>
// //           </>
// //         }
// //       >
// //         <label className="field">
// //           <span className="label">Form title (optional)</span>
// //           <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Customer feedback" autoFocus />
// //         </label>
// //         <span className="label">Start from</span>
// //         <div className="tpl-grid">
// //           {TEMPLATES.map((t) => (
// //             <button
// //               type="button"
// //               key={t.key}
// //               className={`tpl ${template === t.key ? 'on' : ''}`}
// //               onClick={() => setTemplate(t.key)}
// //             >
// //               <span className="tpl-emoji">{t.emoji}</span>
// //               <b>{t.name}</b>
// //               <small>{t.description}</small>
// //             </button>
// //           ))}
// //         </div>
// //       </Modal>

// //       {/* Delete modal */}
// //       <Modal
// //         open={!!toDelete}
// //         onClose={() => !deleting && setToDelete(null)}
// //         title="Delete this form?"
// //         width={460}
// //         footer={
// //           <>
// //             <button className="btn btn-ghost" onClick={() => setToDelete(null)} disabled={deleting}>Cancel</button>
// //             <button className="btn btn-danger" onClick={deleteForm} disabled={deleting}>
// //               {deleting ? 'Deleting…' : 'Delete form'}
// //             </button>
// //           </>
// //         }
// //       >
// //         <p>
// //           <b>{toDelete?.title}</b> and its stored responses will be deleted permanently.
// //           Its Google Sheet stays in your Drive — delete it there if you do not need it.
// //         </p>
// //       </Modal>
// //     </>
// //   );
// // }
