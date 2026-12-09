'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Logo from '@/components/Logo';
import Modal from '@/components/Modal';
import QuestionCard from '@/components/editor/QuestionCard';
import SettingsPanel from '@/components/editor/SettingsPanel';
import ResponsesPanel from '@/components/editor/ResponsesPanel';
import SharePanel from '@/components/editor/SharePanel';
import ThemePicker from '@/components/editor/ThemePicker';
import AiChatPanel from '@/components/ai/AiChatPanel';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/Toast';
import { apiFetch, uploadFormData } from '@/lib/api';
import { DEFAULT_THEME, FIELD_TYPES, FORM_THEMES, OPTION_TYPES, genId, newField } from '@/lib/shared';

const TABS = [
  { key: 'questions', label: 'Questions' },
  { key: 'settings', label: 'Settings' },
  { key: 'responses', label: 'Responses' },
  { key: 'share', label: 'Share & embed' },
];

const SAVE_LABEL = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes…',
  saving: 'Saving…',
  error: 'Save failed — click to retry',
};

export default function FormEditorPage() {
  const { id } = useParams();
  const router = useRouter();
  const toast = useToast();
  const { user, profile, activePlan, loading } = useAuth();
  const canCustomThemes = !!(profile?.isAdmin || activePlan?.features?.canUseCustomThemes);
  const canLocationField = !!(profile?.isAdmin || activePlan?.features?.canUseLocationField);
  const canPaymentField = !!(profile?.isAdmin || activePlan?.features?.canUsePaymentField);
  const canFileField = !!(profile?.isAdmin || activePlan?.features?.canUseFileUpload);
  const canUseAi = !!(profile?.isAdmin || activePlan?.features?.canUseAi);
  const canEditForms = !!(profile?.isAdmin || !activePlan || activePlan.features?.canEditForms);

  const [form, setForm] = useState(null);
  const [notFound, setNotFound] = useState('');
  const [tab, setTab] = useState('questions');
  const [saveState, setSaveState] = useState('saved');
  const [themeOpen, setThemeOpen] = useState(false);
  const [aiAddOpen, setAiAddOpen] = useState(false);
  const [aiAddPrompt, setAiAddPrompt] = useState('');
  const [aiAddBusy, setAiAddBusy] = useState(false);
  const [aiAddErr, setAiAddErr] = useState('');

  const formRef = useRef(null);
  const dirtyRef = useRef(false);
  const timerRef = useRef(null);
  const saveRef = useRef(null);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const res = await apiFetch(`/api/forms/${id}`);
        setForm(res.form);
      } catch (e) {
        setNotFound(e.message);
      }
    })();
  }, [user, id]);

  useEffect(() => {
    formRef.current = form;
  }, [form]);

  /* ----------------------------------------------------------- autosave */
  const save = useCallback(async () => {
    const f = formRef.current;
    if (!f) return;
    if (activePlan && !activePlan.features?.canEditForms) {
      dirtyRef.current = true;
      setSaveState('error');
      toast('Plan expired — Upgrade your plan to edit or publish forms. Old forms & responses are still readable.', 'error');
      return;
    }
    dirtyRef.current = false;
    setSaveState('saving');
    try {
      const res = await apiFetch(`/api/forms/${id}`, {
        method: 'PATCH',
        body: {
          title: f.title,
          description: f.description,
          headerImageUrl: f.headerImageUrl || null,
          headerImageDriveId: f.headerImageDriveId || null,
          fields: f.fields,
          settings: f.settings,
          theme: f.theme,
        },
      });
      setSaveState(dirtyRef.current ? 'dirty' : 'saved');
      if (res.sheetError) toast(res.sheetError, 'error');
    } catch (e) {
      dirtyRef.current = true;
      setSaveState('error');
      toast(e.message, 'error');
    }
  }, [activePlan, canLocationField, canCustomThemes, id, toast]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setSaveState('dirty');
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => saveRef.current?.(), 1200);
  }, []);

  useEffect(() => {
    const warn = (e) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      if (dirtyRef.current) {
        clearTimeout(timerRef.current);
        saveRef.current?.();
      }
    };
  }, []);

  /* ----------------------------------------------------------- edits */
  const patchForm = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    markDirty();
  };
  const setSettings = (patch) => {
    setForm((f) => ({ ...f, settings: { ...f.settings, ...patch } }));
    markDirty();
  };
  const setTheme = (patch) => {
    const next = typeof patch === 'string' ? { color: patch } : patch;
    setForm((f) => ({ ...f, theme: { ...DEFAULT_THEME, ...(f.theme || {}), ...next } }));
    markDirty();
  };

  const uploadMediaImage = async (file) => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await uploadFormData(`/api/forms/${id}/media`, fd);
      toast('Image saved to Local Drive ✓', 'success');
      return res;
    } catch (e) {
      toast(e.message, 'error');
      return null;
    }
  };

  const [headerImgBusy, setHeaderImgBusy] = useState(false);
  const pickHeaderImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setHeaderImgBusy(true);
    try {
      const uploaded = await uploadMediaImage(file);
      if (uploaded?.imageUrl) {
        patchForm({
          headerImageUrl: uploaded.imageUrl,
          headerImageDriveId: uploaded.fileId || '',
        });
      }
    } finally {
      setHeaderImgBusy(false);
    }
  };

  const changeField = (fid, patch) => {
    setForm((f) => ({ ...f, fields: f.fields.map((x) => (x.id === fid ? { ...x, ...patch } : x)) }));
    markDirty();
  };

  const changeType = (fid, type) => {
    if (type === 'location' && !canLocationField) {
      toast('Map / GPS Location question requires a plan upgrade.', 'info');
      return;
    }
    if (type === 'payment' && !canPaymentField) {
      toast('Collect UPI Payment question requires a plan upgrade.', 'info');
      return;
    }
    if (type === 'file' && !canFileField) {
      toast('File upload question requires a plan upgrade.', 'info');
      return;
    }
    setForm((f) => ({
      ...f,
      fields: f.fields.map((x) => {
        if (x.id !== fid) return x;
        const next = { ...x, type };
        if (OPTION_TYPES.includes(type) && !(x.options && x.options.length)) next.options = ['Option 1', 'Option 2'];
        if (type === 'file' && !next.maxSizeMb) {
          next.maxSizeMb = 5;
          next.allowedFileTypes = next.allowedFileTypes || 'all';
        }
        if (type === 'scale' && !next.scaleMax) {
          next.scaleMax = 5;
          next.scaleMinLabel = next.scaleMinLabel || 'Low';
          next.scaleMaxLabel = next.scaleMaxLabel || 'High';
        }
        if (type === 'location') {
          next.locationMode = next.locationMode === 'current_only' ? 'current_only' : 'any';
        }
        if (type === 'payment') {
          next.upiId = next.upiId ?? '';
          next.payeeName = next.payeeName ?? '';
          next.paymentNote = next.paymentNote ?? '';
          next.amountMode = next.amountMode === 'custom' ? 'custom' : 'fixed';
          next.amount = Number(next.amount) > 0 ? Number(next.amount) : 100;
          next.proofMode = next.proofMode || 'either';
        }
        if (type === 'section') next.required = false;
        return next;
      }),
    }));
    markDirty();
  };

  const addField = (type) => {
    if (type === 'location' && !canLocationField) {
      toast('Map / GPS Location question requires a plan upgrade.', 'info');
      return;
    }
    if (type === 'payment' && !canPaymentField) {
      toast('Collect UPI Payment question requires a plan upgrade.', 'info');
      return;
    }
    if (type === 'file' && !canFileField) {
      toast('File upload question requires a plan upgrade.', 'info');
      return;
    }
    setForm((f) => ({ ...f, fields: [...f.fields, newField(type)] }));
    markDirty();
    setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
  };

  const addFieldsWithAi = async () => {
    const prompt = aiAddPrompt.trim();
    if (!prompt || aiAddBusy || !form) return;
    setAiAddErr('');
    setAiAddBusy(true);
    try {
      const res = await apiFetch('/api/ai/add-fields', {
        method: 'POST',
        body: {
          prompt,
          title: form.title,
          existingFields: form.fields.map((f) => ({ type: f.type, label: f.label })),
        },
      });
      if (Array.isArray(res.fields) && res.fields.length) {
        setForm((f) => ({ ...f, fields: [...f.fields, ...res.fields] }));
        markDirty();
        toast(`Added ${res.fields.length} question${res.fields.length === 1 ? '' : 's'} with AI ✓`, 'success');
        setAiAddOpen(false);
        setAiAddPrompt('');
        setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 80);
      }
    } catch (e) {
      setAiAddErr(e.message);
    } finally {
      setAiAddBusy(false);
    }
  };

  const removeField = (fid) => {
    setForm((f) => ({ ...f, fields: f.fields.filter((x) => x.id !== fid) }));
    markDirty();
  };

  const duplicateField = (fid) => {
    setForm((f) => {
      const i = f.fields.findIndex((x) => x.id === fid);
      if (i < 0) return f;
      const copy = {
        ...f.fields[i],
        id: genId('f'),
        options: f.fields[i].options ? [...f.fields[i].options] : undefined,
      };
      const fields = [...f.fields];
      fields.splice(i + 1, 0, copy);
      return { ...f, fields };
    });
    markDirty();
  };

  const moveField = (fid, dir) => {
    setForm((f) => {
      const i = f.fields.findIndex((x) => x.id === fid);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= f.fields.length) return f;
      const fields = [...f.fields];
      [fields[i], fields[j]] = [fields[j], fields[i]];
      return { ...f, fields };
    });
    markDirty();
  };

  /* ----------------------------------------------------------- render */
  if (notFound) {
    return (
      <div className="center-screen">
        <div className="empty">
          <div className="empty-icon">🔍</div>
          <h3>{notFound}</h3>
          <Link href="/dashboard" className="btn btn-primary">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (loading || !user || !form) {
    return (
      <div className="center-screen">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="editor-shell themed" style={{ '--brand': form.theme?.color || '#6c4cf5' }}>
      <header className="editor-top">
        <div className="container editor-top-inner">
          <Link href="/dashboard" className="icon-btn" title="Back to dashboard" aria-label="Back">
            ←
          </Link>
          <Link href="/dashboard" className="editor-logo">
            <Logo size={28} text={false} />
          </Link>
          <div className="editor-title">{form.title || 'Untitled form'}</div>

          <button
            type="button"
            className={`save-pill ${saveState}`}
            onClick={() => saveState === 'error' && save()}
          >
            <i /> {SAVE_LABEL[saveState]}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm editor-theme-btn"
            onClick={() => {
              if (!canCustomThemes) {
                toast('Custom form design & themes require a plan upgrade.', 'info');
                return;
              }
              setThemeOpen(true);
            }}
            title="Change form design & theme"
          >
            🎨 <span className="hide-xs">{FORM_THEMES.find((t) => t.key === (form.theme?.style || 'classic'))?.name || 'Theme'}{!canCustomThemes ? ' 🔒' : ''}</span>
          </button>

          <a className="btn btn-ghost btn-sm" href={`/f/${id}`} target="_blank" rel="noreferrer">
            Preview ↗
          </a>
          <button className="btn btn-primary btn-sm" onClick={() => setTab('share')}>
            Share
          </button>
        </div>

        <div className="container">
          <nav className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                className={`tab ${tab === t.key ? 'on' : ''}`}
                onClick={() => setTab(t.key)}
              >
                {t.label}
                {t.key === 'responses' && <span className="tab-count">{form.responseCount || 0}</span>}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="container editor-main">
        {activePlan && (!activePlan.features?.canEditForms || !activePlan.features?.canCollectResponses) && (
          <div className="banner-warn" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <b>Plan expired</b> — Old form questions and response data can still be read, while editing and new response collection are paused until you renew.
            </div>
            <Link href="/plans" className="btn btn-primary btn-sm">
              Upgrade plan
            </Link>
          </div>
        )}
        {tab === 'questions' && (
          <div className="editor-col">
            <div className="q-card q-card-head">
              {form.headerImageUrl && (
                <div className="q-img-wrap" style={{ marginBottom: 12 }}>
                  <img src={form.headerImageUrl} alt="Form header" className="header-img-banner" />
                  <div className="q-img-bar">
                    <span className="muted" style={{ fontSize: 12 }}>Form Header Image (Saved in Drive)</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => patchForm({ headerImageUrl: null, headerImageDriveId: null })}
                    >
                      Remove header image
                    </button>
                  </div>
                </div>
              )}
              <input
                className="form-title-input"
                value={form.title}
                placeholder="Form title"
                onChange={(e) => patchForm({ title: e.target.value })}
              />
              <textarea
                className="form-desc-input"
                rows={2}
                value={form.description || ''}
                placeholder="Form description (optional)"
                onChange={(e) => patchForm({ description: e.target.value })}
              />
              <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <label className="btn btn-ghost btn-sm" style={{ cursor: headerImgBusy ? 'wait' : 'pointer' }}>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    disabled={headerImgBusy}
                    onChange={pickHeaderImage}
                  />
                  {headerImgBusy ? 'Uploading to Drive…' : form.headerImageUrl ? '🖼️ Change Header Image' : '🖼️ Add Form Header Image'}
                </label>
              </div>
            </div>

            {form.fields.map((field, i) => (
              <QuestionCard
                key={field.id}
                field={field}
                index={i}
                total={form.fields.length}
                canLocationField={canLocationField}
                canPaymentField={canPaymentField}
                canFileField={canFileField}
                onUploadImage={uploadMediaImage}
                onChange={(patch) => changeField(field.id, patch)}
                onTypeChange={(type) => changeType(field.id, type)}
                onDelete={() => removeField(field.id)}
                onDuplicate={() => duplicateField(field.id)}
                onMove={(dir) => moveField(field.id, dir)}
              />
            ))}

            <div className="add-bar">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                <span className="label" style={{ marginBottom: 0 }}>Add a question</span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    if (!canEditForms) {
                      toast('Plan expired — Upgrade your plan to edit forms.', 'info');
                      return;
                    }
                    if (!canUseAi) {
                      toast('AI Form Assistant requires a Gold or Platinum plan.', 'info');
                      return;
                    }
                    setAiAddPrompt('');
                    setAiAddErr('');
                    setAiAddOpen(true);
                  }}
                >
                  ✨ Add fields with AI{!canUseAi ? ' 🔒' : ''}
                </button>
              </div>
              <div className="chips">
                {FIELD_TYPES.map((t) => {
                  const locked =
                    (t.type === 'location' && !canLocationField) ||
                    (t.type === 'payment' && !canPaymentField) ||
                    (t.type === 'file' && !canFileField);
                  return (
                    <button key={t.type} type="button" className="chip" style={locked ? { opacity: 0.72 } : undefined} onClick={() => addField(t.type)}>
                      <i>{locked ? '🔒' : t.icon}</i> {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <SettingsPanel
            form={form}
            onSettings={setSettings}
            onTheme={setTheme}
            onSheet={(sheetUrl, sheetId) => setForm((f) => ({ ...f, sheetUrl, sheetId }))}
          />
        )}

        {tab === 'responses' && (
          <ResponsesPanel
            form={form}
            onCountChange={(n) => setForm((f) => (f.responseCount === n ? f : { ...f, responseCount: n }))}
          />
        )}

        {tab === 'share' && <SharePanel form={form} />}
      </main>

      {/* Theme modal */}
      <Modal
        open={themeOpen}
        onClose={() => setThemeOpen(false)}
        title="🎨 Form Design & Theme"
        width={680}
        footer={
          <>
            <a className="btn btn-ghost" href={`/f/${id}`} target="_blank" rel="noreferrer">
              Preview live form ↗
            </a>
            <button className="btn btn-primary" onClick={() => setThemeOpen(false)}>
              Done
            </button>
          </>
        }
      >
        <p className="muted" style={{ marginBottom: 14 }}>
          Switch how your form looks to respondents. Changes autosave automatically.
        </p>
        <ThemePicker theme={form.theme} onChange={setTheme} canCustomThemes={canCustomThemes} />
      </Modal>

      {/* AI Add Extra Fields Modal */}
      <Modal
        open={aiAddOpen}
        onClose={() => !aiAddBusy && setAiAddOpen(false)}
        title="✨ Add extra fields with AI"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setAiAddOpen(false)} disabled={aiAddBusy}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={addFieldsWithAi}
              disabled={aiAddBusy || !aiAddPrompt.trim()}
            >
              {aiAddBusy ? 'Generating…' : 'Add to form'}
            </button>
          </>
        }
      >
        <p className="muted" style={{ marginBottom: 12 }}>
          Describe extra questions to append to <b>{form.title || 'this form'}</b>. Example:{' '}
          <em>"Add delivery address, map location picker, and preferred time slot."</em>
        </p>
        <textarea
          className="textarea"
          rows={3}
          value={aiAddPrompt}
          onChange={(e) => setAiAddPrompt(e.target.value)}
          placeholder="Describe the new fields to add…"
          autoFocus
          disabled={aiAddBusy}
        />
        {aiAddErr && (
          <div className="alert alert-error" style={{ marginTop: 12 }}>
            {aiAddErr}
          </div>
        )}
      </Modal>

      {/* Form-specific AI chat */}
      <AiChatPanel
        formId={form.id}
        title={`AI · ${form.title || 'Untitled'}`}
        placeholder="Ask about this form, its responses, or settings…"
      />
    </div>
  );
}






// 'use client';
// import { useCallback, useEffect, useRef, useState } from 'react';
// import Link from 'next/link';
// import { useParams, useRouter } from 'next/navigation';
// import Logo from '@/components/Logo';
// import QuestionCard from '@/components/editor/QuestionCard';
// import SettingsPanel from '@/components/editor/SettingsPanel';
// import ResponsesPanel from '@/components/editor/ResponsesPanel';
// import SharePanel from '@/components/editor/SharePanel';
// import { useAuth } from '@/components/AuthProvider';
// import { useToast } from '@/components/Toast';
// import { apiFetch, uploadFormData } from '@/lib/api';
// import { FIELD_TYPES, OPTION_TYPES, genId, newField } from '@/lib/shared';

// const TABS = [
//   { key: 'questions', label: 'Questions' },
//   { key: 'settings', label: 'Settings' },
//   { key: 'responses', label: 'Responses' },
//   { key: 'share', label: 'Share & embed' },
// ];

// const SAVE_LABEL = {
//   saved: 'All changes saved',
//   dirty: 'Unsaved changes…',
//   saving: 'Saving…',
//   error: 'Save failed — click to retry',
// };

// export default function FormEditorPage() {
//   const { id } = useParams();
//   const router = useRouter();
//   const toast = useToast();
//   const { user, activePlan, loading } = useAuth();

//   const [form, setForm] = useState(null);
//   const [notFound, setNotFound] = useState('');
//   const [tab, setTab] = useState('questions');
//   const [saveState, setSaveState] = useState('saved');

//   const formRef = useRef(null);
//   const dirtyRef = useRef(false);
//   const timerRef = useRef(null);
//   const saveRef = useRef(null);

//   useEffect(() => {
//     if (!loading && !user) router.replace('/login');
//   }, [loading, user, router]);

//   useEffect(() => {
//     if (!user) return;
//     (async () => {
//       try {
//         const res = await apiFetch(`/api/forms/${id}`);
//         setForm(res.form);
//       } catch (e) {
//         setNotFound(e.message);
//       }
//     })();
//   }, [user, id]);

//   useEffect(() => { formRef.current = form; }, [form]);

//   /* ----------------------------------------------------------- autosave */
//   const save = useCallback(async () => {
//     const f = formRef.current;
//     if (!f) return;
//     dirtyRef.current = false;
//     setSaveState('saving');
//     try {
//       const res = await apiFetch(`/api/forms/${id}`, {
//         method: 'PATCH',
//         body: { title: f.title, description: f.description, fields: f.fields, settings: f.settings, theme: f.theme },
//       });
//       setSaveState(dirtyRef.current ? 'dirty' : 'saved');
//       if (res.sheetError) toast(res.sheetError, 'error');
//     } catch (e) {
//       dirtyRef.current = true;
//       setSaveState('error');
//       toast(e.message, 'error');
//     }
//   }, [activePlan, canLocationField, canCustomThemes, id, toast]);

//   useEffect(() => { saveRef.current = save; }, [save]);

//   const markDirty = useCallback(() => {
//     dirtyRef.current = true;
//     setSaveState('dirty');
//     clearTimeout(timerRef.current);
//     timerRef.current = setTimeout(() => saveRef.current?.(), 1200);
//   }, []);

//   // save immediately when leaving the page, warn on tab close
//   useEffect(() => {
//     const warn = (e) => {
//       if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; }
//     };
//     window.addEventListener('beforeunload', warn);
//     return () => {
//       window.removeEventListener('beforeunload', warn);
//       if (dirtyRef.current) { clearTimeout(timerRef.current); saveRef.current?.(); }
//     };
//   }, []);

//   /* ----------------------------------------------------------- edits */
//   const patchForm = (patch) => { setForm((f) => ({ ...f, ...patch })); markDirty(); };
//   const setSettings = (patch) => { setForm((f) => ({ ...f, settings: { ...f.settings, ...patch } })); markDirty(); };
//   const setTheme = (color) => { setForm((f) => ({ ...f, theme: { ...f.theme, color } })); markDirty(); };

//   const uploadMediaImage = async (file) => {
//     try {
//       const fd = new FormData();
//       fd.append('file', file);
//       const res = await uploadFormData(`/api/forms/${id}/media`, fd);
//       toast('Image saved to Local Drive ✓', 'success');
//       return res;
//     } catch (e) {
//       toast(e.message, 'error');
//       return null;
//     }
//   };

//   const [headerImgBusy, setHeaderImgBusy] = useState(false);
//   const pickHeaderImage = async (e) => {
//     const file = e.target.files?.[0];
//     e.target.value = '';
//     if (!file) return;
//     setHeaderImgBusy(true);
//     try {
//       const uploaded = await uploadMediaImage(file);
//       if (uploaded?.imageUrl) {
//         patchForm({
//           headerImageUrl: uploaded.imageUrl,
//           headerImageDriveId: uploaded.fileId || '',
//         });
//       }
//     } finally {
//       setHeaderImgBusy(false);
//     }
//   };

//   const changeField = (fid, patch) => {
//     setForm((f) => ({ ...f, fields: f.fields.map((x) => (x.id === fid ? { ...x, ...patch } : x)) }));
//     markDirty();
//   };

//   const changeType = (fid, type) => {
//     setForm((f) => ({
//       ...f,
//       fields: f.fields.map((x) => {
//         if (x.id !== fid) return x;
//         const next = { ...x, type };
//         if (OPTION_TYPES.includes(type) && !(x.options && x.options.length)) next.options = ['Option 1', 'Option 2'];
//         return next;
//       }),
//     }));
//     markDirty();
//   };

//   const addField = (type) => {
//     setForm((f) => ({ ...f, fields: [...f.fields, newField(type)] }));
//     markDirty();
//     setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
//   };

//   const removeField = (fid) => {
//     setForm((f) => ({ ...f, fields: f.fields.filter((x) => x.id !== fid) }));
//     markDirty();
//   };

//   const duplicateField = (fid) => {
//     setForm((f) => {
//       const i = f.fields.findIndex((x) => x.id === fid);
//       if (i < 0) return f;
//       const copy = { ...f.fields[i], id: genId('f'), options: f.fields[i].options ? [...f.fields[i].options] : undefined };
//       const fields = [...f.fields];
//       fields.splice(i + 1, 0, copy);
//       return { ...f, fields };
//     });
//     markDirty();
//   };

//   const moveField = (fid, dir) => {
//     setForm((f) => {
//       const i = f.fields.findIndex((x) => x.id === fid);
//       const j = i + dir;
//       if (i < 0 || j < 0 || j >= f.fields.length) return f;
//       const fields = [...f.fields];
//       [fields[i], fields[j]] = [fields[j], fields[i]];
//       return { ...f, fields };
//     });
//     markDirty();
//   };

//   /* ----------------------------------------------------------- render */
//   if (notFound) {
//     return (
//       <div className="center-screen">
//         <div className="empty">
//           <div className="empty-icon">🔍</div>
//           <h3>{notFound}</h3>
//           <Link href="/dashboard" className="btn btn-primary">Back to dashboard</Link>
//         </div>
//       </div>
//     );
//   }

//   if (loading || !user || !form) {
//     return <div className="center-screen"><div className="spinner" /></div>;
//   }

//   return (
//     <div className="editor-shell themed" style={{ '--brand': form.theme?.color || '#6c4cf5' }}>
//       <header className="editor-top">
//         <div className="container editor-top-inner">
//           <Link href="/dashboard" className="icon-btn" title="Back to dashboard" aria-label="Back">←</Link>
//           <Link href="/dashboard" className="editor-logo"><Logo size={28} text={false} /></Link>
//           <div className="editor-title">{form.title || 'Untitled form'}</div>

//           <button
//             type="button"
//             className={`save-pill ${saveState}`}
//             onClick={() => saveState === 'error' && save()}
//           >
//             <i /> {SAVE_LABEL[saveState]}
//           </button>

//           <a className="btn btn-ghost btn-sm" href={`/f/${id}`} target="_blank" rel="noreferrer">Preview ↗</a>
//           <button className="btn btn-primary btn-sm" onClick={() => setTab('share')}>Share</button>
//         </div>

//         <div className="container">
//           <nav className="tabs" role="tablist">
//             {TABS.map((t) => (
//               <button
//                 key={t.key}
//                 role="tab"
//                 aria-selected={tab === t.key}
//                 className={`tab ${tab === t.key ? 'on' : ''}`}
//                 onClick={() => setTab(t.key)}
//               >
//                 {t.label}
//                 {t.key === 'responses' && <span className="tab-count">{form.responseCount || 0}</span>}
//               </button>
//             ))}
//           </nav>
//         </div>
//       </header>

//       <main className="container editor-main">
//         {tab === 'questions' && (
//           <div className="editor-col">
//             <div className="q-card q-card-head">
//               <input
//                 className="form-title-input"
//                 value={form.title}
//                 placeholder="Form title"
//                 onChange={(e) => patchForm({ title: e.target.value })}
//               />
//               <textarea
//                 className="form-desc-input"
//                 rows={2}
//                 value={form.description || ''}
//                 placeholder="Form description (optional)"
//                 onChange={(e) => patchForm({ description: e.target.value })}
//               />
//             </div>

//             {form.fields.map((field, i) => (
//               <QuestionCard
//                 key={field.id}
//                 field={field}
//                 index={i}
//                 total={form.fields.length}
//                 onChange={(patch) => changeField(field.id, patch)}
//                 onTypeChange={(type) => changeType(field.id, type)}
//                 onDelete={() => removeField(field.id)}
//                 onDuplicate={() => duplicateField(field.id)}
//                 onMove={(dir) => moveField(field.id, dir)}
//               />
//             ))}

//             <div className="add-bar">
//               <span className="label">Add a question</span>
//               <div className="chips">
//                 {FIELD_TYPES.map((t) => (
//                   <button key={t.type} type="button" className="chip" onClick={() => addField(t.type)}>
//                     <i>{t.icon}</i> {t.label}
//                   </button>
//                 ))}
//               </div>
//             </div>
//           </div>
//         )}

//         {tab === 'settings' && (
//           <SettingsPanel
//             form={form}
//             onSettings={setSettings}
//             onTheme={setTheme}
//             onSheet={(sheetUrl, sheetId) => setForm((f) => ({ ...f, sheetUrl, sheetId }))}
//           />
//         )}

//         {tab === 'responses' && (
//           <ResponsesPanel
//             form={form}
//             onCountChange={(n) => setForm((f) => (f.responseCount === n ? f : { ...f, responseCount: n }))}
//           />
//         )}

//         {tab === 'share' && <SharePanel form={form} />}
//       </main>
//     </div>
//   );
// }
