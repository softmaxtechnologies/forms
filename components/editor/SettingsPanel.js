'use client';
import { useState } from 'react';
import Toggle from '../Toggle';
import { useToast } from '../Toast';
import { useAuth } from '../AuthProvider';
import { apiFetch, downloadFile } from '@/lib/api';
import { THEME_COLORS, STORAGE_MODES } from '@/lib/shared';

function Row({ title, desc, disabled, children }) {
  return (
    <div className={`setting-row ${disabled ? 'disabled' : ''}`}>
      <div>
        <b>{title}</b>
        <p className="muted">{desc}</p>
      </div>
      {children}
    </div>
  );
}

export default function SettingsPanel({ form, onSettings, onTheme, onSheet }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const s = form.settings;
  const isSheetOnly = s.storageMode === 'sheet';

  async function run(key, fn) {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  }

  const connectGoogle = () =>
    run('connect', async () => {
      const res = await apiFetch('/api/google/auth-url', { method: 'POST' });
      window.location.href = res.url;
    });

  const createSheet = () =>
    run('create', async () => {
      const res = await apiFetch(`/api/forms/${form.id}/sheet`, { method: 'POST', body: {} });
      onSheet(res.sheetUrl, res.sheetId);
      toast('Google Sheet created ✓', 'success');
    });

  const resync = () =>
    run('resync', async () => {
      await apiFetch(`/api/forms/${form.id}/sheet`, { method: 'POST', body: { resync: true } });
      toast('Sheet re-synced with all responses ✓', 'success');
    });

  const download = (format) =>
    run(`dl-${format}`, () => downloadFile(`/api/forms/${form.id}/export?format=${format}`, `responses.${format}`));

  return (
    <div className="editor-col">
      {/* ---- Storage mode ---- */}
      <section className="panel">
        <h3>💾 Where should responses be stored?</h3>
        <p className="muted">
          <b>Firestore</b> is fast and reliable (responses mirrored to your Sheet).
          <b> Sheet-only</b> writes straight to your Google Sheet — saves our storage but is rate-limited by Google.
        </p>
        <div className="tpl-grid">
          {STORAGE_MODES.map((m) => (
            <button
              type="button"
              key={m.value}
              className={`tpl ${s.storageMode === m.value ? 'on' : ''}`}
              onClick={() => onSettings({ storageMode: m.value })}
            >
              <span className="tpl-emoji">{m.value === 'sheet' ? '📗' : '☁️'}</span>
              <b>{m.label}</b>
              <small>{m.desc}</small>
            </button>
          ))}
        </div>
        {isSheetOnly && (
          <p className="hint" style={{ marginTop: 14 }}>
            ⚠️ Sheet-only mode: delete-response and one-response-per-user are disabled. Responses are read from
            your Sheet (rate-limited by Google). Make sure Google Drive is connected.
          </p>
        )}
      </section>

      {/* ---- Google Sheet ---- */}
      <section className="panel">
        <h3>📗 Google Sheet (Excel)</h3>
        {form.sheetUrl ? (
          <>
            <p className="muted">
              Every new response is added as a row to this sheet in your Google Drive. Only you can open it
              (until you share it).
            </p>
            <div className="btn-row">
              <a className="btn btn-primary" href={form.sheetUrl} target="_blank" rel="noreferrer">Open in Google Sheets ↗</a>
              <button className="btn btn-ghost" onClick={() => download('xlsx')} disabled={!!busy}>
                {busy === 'dl-xlsx' ? 'Preparing…' : 'Download .xlsx'}
              </button>
              <button className="btn btn-ghost" onClick={() => download('csv')} disabled={!!busy}>Download .csv</button>
              {!isSheetOnly && (
                <button className="btn btn-ghost" onClick={resync} disabled={!!busy}>
                  {busy === 'resync' ? 'Syncing…' : 'Re-sync sheet'}
                </button>
              )}
            </div>
          </>
        ) : profile?.googleConnected ? (
          <>
            <p className="muted">This form does not have a Google Sheet yet. Create one — existing responses will be copied into it.</p>
            <button className="btn btn-primary" onClick={createSheet} disabled={!!busy}>
              {busy === 'create' ? 'Creating…' : 'Create Google Sheet'}
            </button>
          </>
        ) : (
          <>
            <p className="muted">Connect your Google Drive so Softmax Forms can create a sheet and fill it with responses.</p>
            <button className="btn btn-primary" onClick={connectGoogle} disabled={!!busy}>
              {busy === 'connect' ? 'Opening Google…' : 'Connect Google Drive'}
            </button>
          </>
        )}
      </section>

      {/* ---- Access ---- */}
      <section className="panel">
        <h3>🔐 Access & protection</h3>
        <Row title="Accept responses" desc="Turn this off to close the form. Visitors will see a “not accepting responses” message.">
          <Toggle checked={s.acceptResponses} onChange={(v) => onSettings({ acceptResponses: v })} label="Accept responses" />
        </Row>
        <Row title="Require sign-in" desc="Respondents must sign in with Google or email before answering. Their email is saved in the sheet.">
          <Toggle
            checked={s.requireSignin}
            onChange={(v) => onSettings({ requireSignin: v, oneResponsePerUser: v ? s.oneResponsePerUser : false })}
            label="Require sign-in"
          />
        </Row>
        <Row
          title="One response per person"
          desc="Each signed-in respondent can submit only once. (Firestore mode only.)"
          disabled={!s.requireSignin || isSheetOnly}
        >
          <Toggle
            checked={s.oneResponsePerUser}
            disabled={!s.requireSignin || isSheetOnly}
            onChange={(v) => onSettings({ oneResponsePerUser: v })}
            label="One response per person"
          />
        </Row>
        <Row title="Captcha" desc="Ask a quick maths question before submitting to block spam bots.">
          <Toggle checked={s.captcha} onChange={(v) => onSettings({ captcha: v })} label="Captcha" />
        </Row>
      </section>

      {/* ---- Confirmation ---- */}
      <section className="panel">
        <h3>💬 Confirmation message</h3>
        <p className="muted">Shown after someone submits the form.</p>
        <textarea
          className="textarea"
          rows={3}
          maxLength={500}
          value={s.confirmationMessage}
          onChange={(e) => onSettings({ confirmationMessage: e.target.value })}
        />
      </section>

      {/* ---- Theme ---- */}
      <section className="panel">
        <h3>🎨 Accent colour</h3>
        <div className="swatches">
          {THEME_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch ${form.theme?.color === c ? 'on' : ''}`}
              style={{ background: c }}
              onClick={() => onTheme(c)}
              aria-label={`Use colour ${c}`}
            />
          ))}
        </div>
      </section>
    </div>
  );
}



// 'use client';
// import { useState } from 'react';
// import Toggle from '../Toggle';
// import { useToast } from '../Toast';
// import { useAuth } from '../AuthProvider';
// import { apiFetch, downloadFile } from '@/lib/api';
// import { THEME_COLORS } from '@/lib/shared';

// function Row({ title, desc, disabled, children }) {
//   return (
//     <div className={`setting-row ${disabled ? 'disabled' : ''}`}>
//       <div>
//         <b>{title}</b>
//         <p className="muted">{desc}</p>
//       </div>
//       {children}
//     </div>
//   );
// }

// export default function SettingsPanel({ form, onSettings, onTheme, onSheet }) {
//   const { profile } = useAuth();
//   const toast = useToast();
//   const [busy, setBusy] = useState('');
//   const s = form.settings;

//   async function run(key, fn) {
//     setBusy(key);
//     try {
//       await fn();
//     } catch (e) {
//       toast(e.message, 'error');
//     } finally {
//       setBusy('');
//     }
//   }

//   const connectGoogle = () =>
//     run('connect', async () => {
//       const res = await apiFetch('/api/google/auth-url', { method: 'POST' });
//       window.location.href = res.url;
//     });

//   const createSheet = () =>
//     run('create', async () => {
//       const res = await apiFetch(`/api/forms/${form.id}/sheet`, { method: 'POST', body: {} });
//       onSheet(res.sheetUrl, res.sheetId);
//       toast('Google Sheet created ✓', 'success');
//     });

//   const resync = () =>
//     run('resync', async () => {
//       await apiFetch(`/api/forms/${form.id}/sheet`, { method: 'POST', body: { resync: true } });
//       toast('Sheet re-synced with all responses ✓', 'success');
//     });

//   const download = (format) =>
//     run(`dl-${format}`, () => downloadFile(`/api/forms/${form.id}/export?format=${format}`, `responses.${format}`));

//   return (
//     <div className="editor-col">
//       {/* ---- Google Sheet ---- */}
//       <section className="panel">
//         <h3>📗 Google Sheet (Excel)</h3>
//         {form.sheetUrl ? (
//           <>
//             <p className="muted">
//               Every new response is added as a row to this sheet in your Google Drive. Only you can open it
//               (until you share it).
//             </p>
//             <div className="btn-row">
//               <a className="btn btn-primary" href={form.sheetUrl} target="_blank" rel="noreferrer">Open in Google Sheets ↗</a>
//               <button className="btn btn-ghost" onClick={() => download('xlsx')} disabled={!!busy}>
//                 {busy === 'dl-xlsx' ? 'Preparing…' : 'Download .xlsx'}
//               </button>
//               <button className="btn btn-ghost" onClick={() => download('csv')} disabled={!!busy}>Download .csv</button>
//               <button className="btn btn-ghost" onClick={resync} disabled={!!busy}>
//                 {busy === 'resync' ? 'Syncing…' : 'Re-sync sheet'}
//               </button>
//             </div>
//           </>
//         ) : profile?.googleConnected ? (
//           <>
//             <p className="muted">This form does not have a Google Sheet yet. Create one — existing responses will be copied into it.</p>
//             <button className="btn btn-primary" onClick={createSheet} disabled={!!busy}>
//               {busy === 'create' ? 'Creating…' : 'Create Google Sheet'}
//             </button>
//           </>
//         ) : (
//           <>
//             <p className="muted">Connect your Google Drive so Softmax Forms can create a sheet and fill it with responses.</p>
//             <button className="btn btn-primary" onClick={connectGoogle} disabled={!!busy}>
//               {busy === 'connect' ? 'Opening Google…' : 'Connect Google Drive'}
//             </button>
//           </>
//         )}
//       </section>

//       {/* ---- Access ---- */}
//       <section className="panel">
//         <h3>🔐 Access & protection</h3>
//         <Row title="Accept responses" desc="Turn this off to close the form. Visitors will see a “not accepting responses” message.">
//           <Toggle checked={s.acceptResponses} onChange={(v) => onSettings({ acceptResponses: v })} label="Accept responses" />
//         </Row>
//         <Row title="Require sign-in" desc="Respondents must sign in with Google or email before answering. Their email is saved in the sheet.">
//           <Toggle
//             checked={s.requireSignin}
//             onChange={(v) => onSettings({ requireSignin: v, oneResponsePerUser: v ? s.oneResponsePerUser : false })}
//             label="Require sign-in"
//           />
//         </Row>
//         <Row title="One response per person" desc="Each signed-in respondent can submit only once." disabled={!s.requireSignin}>
//           <Toggle
//             checked={s.oneResponsePerUser}
//             disabled={!s.requireSignin}
//             onChange={(v) => onSettings({ oneResponsePerUser: v })}
//             label="One response per person"
//           />
//         </Row>
//         <Row title="Captcha" desc="Ask a quick maths question before submitting to block spam bots.">
//           <Toggle checked={s.captcha} onChange={(v) => onSettings({ captcha: v })} label="Captcha" />
//         </Row>
//       </section>

//       {/* ---- Confirmation ---- */}
//       <section className="panel">
//         <h3>💬 Confirmation message</h3>
//         <p className="muted">Shown after someone submits the form.</p>
//         <textarea
//           className="textarea"
//           rows={3}
//           maxLength={500}
//           value={s.confirmationMessage}
//           onChange={(e) => onSettings({ confirmationMessage: e.target.value })}
//         />
//       </section>

//       {/* ---- Theme ---- */}
//       <section className="panel">
//         <h3>🎨 Accent colour</h3>
//         <div className="swatches">
//           {THEME_COLORS.map((c) => (
//             <button
//               key={c}
//               type="button"
//               className={`swatch ${form.theme?.color === c ? 'on' : ''}`}
//               style={{ background: c }}
//               onClick={() => onTheme(c)}
//               aria-label={`Use colour ${c}`}
//             />
//           ))}
//         </div>
//       </section>
//     </div>
//   );
// }
