'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Logo from '@/components/Logo';
import QuestionCard from '@/components/editor/QuestionCard';
import SettingsPanel from '@/components/editor/SettingsPanel';
import ResponsesPanel from '@/components/editor/ResponsesPanel';
import SharePanel from '@/components/editor/SharePanel';
import AiChatPanel from '@/components/ai/AiChatPanel';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/Toast';
import { apiFetch } from '@/lib/api';
import { FIELD_TYPES, OPTION_TYPES, genId, newField } from '@/lib/shared';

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
  const { user, loading } = useAuth();

  const [form, setForm] = useState(null);
  const [notFound, setNotFound] = useState('');
  const [tab, setTab] = useState('questions');
  const [saveState, setSaveState] = useState('saved');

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
    dirtyRef.current = false;
    setSaveState('saving');
    try {
      const res = await apiFetch(`/api/forms/${id}`, {
        method: 'PATCH',
        body: {
          title: f.title,
          description: f.description,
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
  }, [id, toast]);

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
  const setTheme = (color) => {
    setForm((f) => ({ ...f, theme: { ...f.theme, color } }));
    markDirty();
  };

  const changeField = (fid, patch) => {
    setForm((f) => ({ ...f, fields: f.fields.map((x) => (x.id === fid ? { ...x, ...patch } : x)) }));
    markDirty();
  };

  const changeType = (fid, type) => {
    setForm((f) => ({
      ...f,
      fields: f.fields.map((x) => {
        if (x.id !== fid) return x;
        const next = { ...x, type };
        if (OPTION_TYPES.includes(type) && !(x.options && x.options.length)) next.options = ['Option 1', 'Option 2'];
        return next;
      }),
    }));
    markDirty();
  };

  const addField = (type) => {
    setForm((f) => ({ ...f, fields: [...f.fields, newField(type)] }));
    markDirty();
    setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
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
        {tab === 'questions' && (
          <div className="editor-col">
            <div className="q-card q-card-head">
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
            </div>

            {form.fields.map((field, i) => (
              <QuestionCard
                key={field.id}
                field={field}
                index={i}
                total={form.fields.length}
                onChange={(patch) => changeField(field.id, patch)}
                onTypeChange={(type) => changeType(field.id, type)}
                onDelete={() => removeField(field.id)}
                onDuplicate={() => duplicateField(field.id)}
                onMove={(dir) => moveField(field.id, dir)}
              />
            ))}

            <div className="add-bar">
              <span className="label">Add a question</span>
              <div className="chips">
                {FIELD_TYPES.map((t) => (
                  <button key={t.type} type="button" className="chip" onClick={() => addField(t.type)}>
                    <i>{t.icon}</i> {t.label}
                  </button>
                ))}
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
// import { apiFetch } from '@/lib/api';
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
//   const { user, loading } = useAuth();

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
//   }, [id, toast]);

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
