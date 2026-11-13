'use client';
import { useCallback, useEffect, useState } from 'react';
import { useToast } from '../Toast';
import { apiFetch, downloadFile } from '@/lib/api';
import { formatDateTime } from '@/lib/shared';

function show(v) {
  if (v === undefined || v === null || v === '') return <span className="dash">—</span>;
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

export default function ResponsesPanel({ form, onCountChange }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const isSheetOnly = form.settings?.storageMode === 'sheet';

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/forms/${form.id}/responses`);
      setRows(res.responses);
      setTotal(res.total);
      onCountChange?.(res.total);
    } catch (e) {
      toast(e.message, 'error');
      setRows([]);
    }
  }, [form.id, toast, onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(row) {
    if (!window.confirm('Delete this response? This cannot be undone.')) return;
    try {
      const res = await apiFetch(`/api/forms/${form.id}/responses?rid=${row.id}`, { method: 'DELETE' });
      setRows((list) => list.filter((r) => r.id !== row.id));
      setTotal((t) => Math.max(0, t - 1));
      if (res.sheetError) toast(res.sheetError, 'error');
      else toast('Response deleted.', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  async function dl(format) {
    setBusy(true);
    try {
      await downloadFile(`/api/forms/${form.id}/export?format=${format}`, `responses.${format}`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="editor-col wide">
      <div className="resp-head">
        <div>
          <h2>
            {total} {total === 1 ? 'response' : 'responses'}
          </h2>
          <p className="muted">
            {isSheetOnly ? 'Live from your drive · newest first' : 'Newest first · showing up to 500'}
          </p>
        </div>
        <div className="btn-row">
          <button className="btn btn-ghost btn-sm" onClick={load}>
            ↻ Refresh
          </button>
          {form.sheetUrl && (
            <a className="btn btn-ghost btn-sm" href={form.sheetUrl} target="_blank" rel="noreferrer">
              Open spreadsheet ↗
            </a>
          )}
          {form.sheetUrl && (
            <button className="btn btn-ghost btn-sm" onClick={() => dl('xlsx')} disabled={busy}>
              Excel
            </button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={() => dl('csv')} disabled={busy}>
            CSV
          </button>
        </div>
      </div>

      {rows === null ? (
        <div className="center-screen small">
          <div className="spinner" />
        </div>
      ) : rows.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">📭</div>
          <h3>No responses yet</h3>
          <p className="muted">Share your form and answers will appear here.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Submitted</th>
                {form.settings.requireSignin && <th>Respondent</th>}
                {form.fields.map((f) => (
                  <th key={f.id}>{f.label || 'Untitled'}</th>
                ))}
                {!isSheetOnly && <th />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap">{formatDateTime(r.submittedAt)}</td>
                  {form.settings.requireSignin && <td>{show(r.respondentEmail)}</td>}
                  {form.fields.map((f) => (
                    <td
                      key={f.id}
                      title={
                        Array.isArray(r.answers?.[f.id])
                          ? r.answers[f.id].join(', ')
                          : String(r.answers?.[f.id] ?? '')
                      }
                    >
                      {show(r.answers?.[f.id])}
                    </td>
                  ))}
                  {!isSheetOnly && (
                    <td>
                      <button className="icon-btn danger" title="Delete response" onClick={() => remove(r)}>
                        🗑
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}











// 'use client';
// import { useCallback, useEffect, useState } from 'react';
// import { useToast } from '../Toast';
// import { apiFetch, downloadFile } from '@/lib/api';
// import { formatDateTime } from '@/lib/shared';

// function show(v) {
//   if (v === undefined || v === null || v === '') return <span className="dash">—</span>;
//   if (Array.isArray(v)) return v.join(', ');
//   return String(v);
// }

// export default function ResponsesPanel({ form, onCountChange }) {
//   const toast = useToast();
//   const [rows, setRows] = useState(null);
//   const [total, setTotal] = useState(0);
//   const [busy, setBusy] = useState(false);
//   const isSheetOnly = form.settings?.storageMode === 'sheet';

//   const load = useCallback(async () => {
//     try {
//       const res = await apiFetch(`/api/forms/${form.id}/responses`);
//       setRows(res.responses);
//       setTotal(res.total);
//       onCountChange?.(res.total);
//     } catch (e) {
//       toast(e.message, 'error');
//       setRows([]);
//     }
//   }, [form.id, toast, onCountChange]);

//   useEffect(() => { load(); }, [load]);

//   async function remove(row) {
//     if (!window.confirm('Delete this response? This cannot be undone.')) return;
//     try {
//       const res = await apiFetch(`/api/forms/${form.id}/responses?rid=${row.id}`, { method: 'DELETE' });
//       setRows((list) => list.filter((r) => r.id !== row.id));
//       setTotal((t) => Math.max(0, t - 1));
//       if (res.sheetError) toast(res.sheetError, 'error');
//       else toast('Response deleted.', 'success');
//     } catch (e) {
//       toast(e.message, 'error');
//     }
//   }

//   async function dl(format) {
//     setBusy(true);
//     try {
//       await downloadFile(`/api/forms/${form.id}/export?format=${format}`, `responses.${format}`);
//     } catch (e) {
//       toast(e.message, 'error');
//     } finally {
//       setBusy(false);
//     }
//   }

//   return (
//     <div className="editor-col wide">
//       <div className="resp-head">
//         <div>
//           <h2>{total} {total === 1 ? 'response' : 'responses'}</h2>
//           <p className="muted">
//             {isSheetOnly ? 'Read live from your Google Sheet · newest first' : 'Newest first · showing up to 500'}
//           </p>
//         </div>
//         <div className="btn-row">
//           <button className="btn btn-ghost btn-sm" onClick={load}>↻ Refresh</button>
//           {form.sheetUrl && (
//             <a className="btn btn-ghost btn-sm" href={form.sheetUrl} target="_blank" rel="noreferrer">Open Sheet ↗</a>
//           )}
//           {form.sheetUrl && (
//             <button className="btn btn-ghost btn-sm" onClick={() => dl('xlsx')} disabled={busy}>.xlsx</button>
//           )}
//           <button className="btn btn-ghost btn-sm" onClick={() => dl('csv')} disabled={busy}>.csv</button>
//         </div>
//       </div>

//       {rows === null ? (
//         <div className="center-screen small"><div className="spinner" /></div>
//       ) : rows.length === 0 ? (
//         <div className="empty">
//           <div className="empty-icon">📭</div>
//           <h3>No responses yet</h3>
//           <p className="muted">Share your form and the answers will appear here — and in your Google Sheet.</p>
//         </div>
//       ) : (
//         <div className="table-wrap">
//           <table className="table">
//             <thead>
//               <tr>
//                 <th>Submitted</th>
//                 {form.settings.requireSignin && <th>Respondent</th>}
//                 {form.fields.map((f) => <th key={f.id}>{f.label || 'Untitled'}</th>)}
//                 {!isSheetOnly && <th />}
//               </tr>
//             </thead>
//             <tbody>
//               {rows.map((r) => (
//                 <tr key={r.id}>
//                   <td className="nowrap">{formatDateTime(r.submittedAt)}</td>
//                   {form.settings.requireSignin && <td>{show(r.respondentEmail)}</td>}
//                   {form.fields.map((f) => (
//                     <td key={f.id} title={Array.isArray(r.answers?.[f.id]) ? r.answers[f.id].join(', ') : String(r.answers?.[f.id] ?? '')}>
//                       {show(r.answers?.[f.id])}
//                     </td>
//                   ))}
//                   {!isSheetOnly && (
//                     <td>
//                       <button className="icon-btn danger" title="Delete response" onClick={() => remove(r)}>🗑</button>
//                     </td>
//                   )}
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         </div>
//       )}
//     </div>
//   );
// }


