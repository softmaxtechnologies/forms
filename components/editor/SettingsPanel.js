'use client';
import { useState } from 'react';
import Toggle from '../Toggle';
import { useToast } from '../Toast';
import { useAuth } from '../AuthProvider';
import { apiFetch, downloadFile } from '@/lib/api';
import { STORAGE_MODES } from '@/lib/shared';
import ThemePicker from './ThemePicker';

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
  const { profile, activePlan } = useAuth();
  const canCloud = !!(profile?.isAdmin || activePlan?.features?.canUseCloudStorage);
  const canLocalSync = !!(profile?.isAdmin || activePlan?.features?.canUseLocalStorageSync);
  const canExport = !!(profile?.isAdmin || activePlan?.features?.canExportExcelCsv);
  const canCollect = !!(profile?.isAdmin || activePlan?.features?.canCollectResponses);
  const canCustomThemes = !!(profile?.isAdmin || activePlan?.features?.canUseCustomThemes);
  const canViewAnalytics = !!(profile?.isAdmin || activePlan?.features?.canViewResponses);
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
      toast('Spreadsheet created ✓', 'success');
    });

  const resync = () =>
    run('resync', async () => {
      await apiFetch(`/api/forms/${form.id}/sheet`, { method: 'POST', body: { resync: true } });
      toast('Spreadsheet updated ✓', 'success');
    });

  const download = (format, scope = canViewAnalytics ? 'both' : 'data') => {
    if (!canExport) {
      toast('Upgrade your plan to download Excel / CSV files.', 'info');
      return;
    }
    return run(`dl-${format}`, async () => {
      const name = await downloadFile(`/api/forms/${form.id}/export?format=${format}&scope=${scope}`, `responses.${format}`);
      toast(`${name || `responses.${format}`} downloaded ✓`, 'success');
    });
  };

  return (
    <div className="editor-col">
      {/* ---- Storage preference ---- */}
      <section className="panel">
        <h3>💾 Where should responses live?</h3>
        <p className="muted">
          Pick how new responses are stored. You can change this any time.
        </p>
        <div className="tpl-grid">
          {STORAGE_MODES.map((m) => {
            const lockedCloud = m.value === 'firestore' && !canCloud;
            return (
              <button
                type="button"
                key={m.value}
                className={`tpl ${s.storageMode === m.value ? 'on' : ''}`}
                style={lockedCloud ? { opacity: 0.72 } : undefined}
                onClick={() => {
                  if (lockedCloud) {
                    toast('Cloud Storage save requires a plan upgrade. Using Local Storage by default.', 'info');
                    return;
                  }
                  onSettings({ storageMode: m.value });
                }}
              >
                <span className="tpl-emoji">{lockedCloud ? '🔒' : m.icon}</span>
                <b>{m.label}{lockedCloud ? ' (Plan)' : ''}</b>
                <small>{m.desc}</small>
              </button>
            );
          })}
        </div>
        {isSheetOnly && (
          <p className="hint" style={{ marginTop: 14 }}>
            With <b>Local Drive</b>, responses are read live from your drive. Delete-response and
            one-response-per-person features are paused in this mode.
          </p>
        )}
      </section>

      {/* ---- Spreadsheet ---- */}
      <section className="panel">
        <h3>📗 Spreadsheet</h3>
        {form.sheetUrl ? (
          <>
            <p className="muted">
              Every new response is added to a spreadsheet inside your drive. Only you can open it
              (unless you choose to share it).
            </p>
            <div className="btn-row">
              <a className="btn btn-primary" href={form.sheetUrl} target="_blank" rel="noreferrer">
                Open spreadsheet ↗
              </a>
              <button className="btn btn-ghost" onClick={() => download('xlsx')} disabled={!!busy}>
                {busy === 'dl-xlsx' ? 'Preparing…' : 'Download Excel'}
              </button>
              <button className="btn btn-ghost" onClick={() => download('csv')} disabled={!!busy}>
                Download CSV
              </button>
              <button className="btn btn-ghost" onClick={() => download('pdf')} disabled={!!busy}>
                {busy === 'dl-pdf' ? 'Preparing…' : 'Download PDF'}
              </button>
              <button className="btn btn-ghost" onClick={() => download('doc')} disabled={!!busy}>
                {busy === 'dl-doc' ? 'Preparing…' : 'Download Word'}
              </button>
              {!isSheetOnly && (
                <button className="btn btn-ghost" onClick={resync} disabled={!!busy}>
                  {busy === 'resync' ? 'Updating…' : 'Refresh spreadsheet'}
                </button>
              )}
            </div>
          </>
        ) : profile?.googleConnected ? (
          <>
            <p className="muted">
              This form doesn&apos;t have a spreadsheet yet. Create one — existing responses will be copied into it.
            </p>
            <button className="btn btn-primary" onClick={createSheet} disabled={!!busy}>
              {busy === 'create' ? 'Creating…' : 'Create spreadsheet'}
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              Responses save cleanly in your Local Storage and can be exported anytime — Google Drive link is optional.
            </p>
            <div className="btn-row">
              <button className="btn btn-ghost" onClick={() => download('csv')} disabled={!!busy}>
                Download CSV
              </button>
              <button className="btn btn-ghost" onClick={() => download('pdf')} disabled={!!busy}>
                Download PDF
              </button>
              <button className="btn btn-ghost" onClick={() => download('doc')} disabled={!!busy}>
                Download Word
              </button>
              {canLocalSync && (
                <button className="btn btn-ghost" onClick={connectGoogle} disabled={!!busy}>
                  {busy === 'connect' ? 'Opening…' : 'Connect Local Drive (Optional)'}
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* ---- Access ---- */}
      <section className="panel">
        <h3>🔐 Access & protection</h3>
        <Row
          title="Accept responses"
          desc="Turn this off to close the form. Visitors will see a “not accepting responses” message."
        >
          <Toggle
            checked={s.acceptResponses}
            onChange={(v) => {
              if (v && !canCollect) {
                toast('Upgrade your plan to accept new responses.', 'info');
                return;
              }
              onSettings({ acceptResponses: v });
            }}
            label="Accept responses"
          />
        </Row>
        <Row
          title="Require sign-in"
          desc="Respondents must sign in before answering. Their email is saved with the response."
        >
          <Toggle
            checked={s.requireSignin}
            onChange={(v) => onSettings({ requireSignin: v, oneResponsePerUser: v ? s.oneResponsePerUser : false })}
            label="Require sign-in"
          />
        </Row>
        <Row
          title="One response per person"
          desc="Each signed-in respondent can submit only once."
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
        <h3>🎨 Form Design &amp; Theme</h3>
        <p className="muted">Choose how your form looks and feels to respondents — classic card, exam portal, step-by-step, dark mode &amp; more.</p>
        <ThemePicker theme={form.theme} onChange={onTheme} canCustomThemes={canCustomThemes} />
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
// import { STORAGE_MODES } from '@/lib/shared';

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
//   const isSheetOnly = s.storageMode === 'sheet';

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
//       {/* ---- Storage mode ---- */}
//       <section className="panel">
//         <h3>💾 Where should responses be stored?</h3>
//         <p className="muted">
//           <b>Firestore</b> is fast and reliable (responses mirrored to your Sheet).
//           <b> Sheet-only</b> writes straight to your Google Sheet — saves our storage but is rate-limited by Google.
//         </p>
//         <div className="tpl-grid">
//           {STORAGE_MODES.map((m) => (
//             <button
//               type="button"
//               key={m.value}
//               className={`tpl ${s.storageMode === m.value ? 'on' : ''}`}
//               onClick={() => onSettings({ storageMode: m.value })}
//             >
//               <span className="tpl-emoji">{m.value === 'sheet' ? '📗' : '☁️'}</span>
//               <b>{m.label}</b>
//               <small>{m.desc}</small>
//             </button>
//           ))}
//         </div>
//         {isSheetOnly && (
//           <p className="hint" style={{ marginTop: 14 }}>
//             ⚠️ Sheet-only mode: delete-response and one-response-per-user are disabled. Responses are read from
//             your Sheet (rate-limited by Google). Make sure Google Drive is connected.
//           </p>
//         )}
//       </section>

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
//               {!isSheetOnly && (
//                 <button className="btn btn-ghost" onClick={resync} disabled={!!busy}>
//                   {busy === 'resync' ? 'Syncing…' : 'Re-sync sheet'}
//                 </button>
//               )}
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
//         <Row
//           title="One response per person"
//           desc="Each signed-in respondent can submit only once. (Firestore mode only.)"
//           disabled={!s.requireSignin || isSheetOnly}
//         >
//           <Toggle
//             checked={s.oneResponsePerUser}
//             disabled={!s.requireSignin || isSheetOnly}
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


