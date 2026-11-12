// Form helpers (server only): sanitising input, validating answers, building sheet rows.
import { db } from './firebaseAdmin';
import { ApiError } from './server';
import { getUserAuth, writeAll, readSheet, SHEET_TAB } from './google';
import { FIELD_TYPES, OPTION_TYPES, DEFAULT_SETTINGS, DEFAULT_THEME, THEME_COLORS, genId } from './shared';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/* ------------------------------------------------------------------ sanitising */

export function sanitizeFields(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  return input.slice(0, 100).map((raw) => {
    const f = raw && typeof raw === 'object' ? raw : {};
    const type = FIELD_TYPES.some((t) => t.type === f.type) ? f.type : 'short';
    let id = typeof f.id === 'string' && /^[a-zA-Z0-9_-]{3,40}$/.test(f.id) ? f.id : genId('f');
    if (seen.has(id)) id = genId('f');
    seen.add(id);

    const field = {
      id,
      type,
      label: String(f.label ?? '').slice(0, 300),
      description: String(f.description ?? '').slice(0, 500),
      required: !!f.required,
    };
    if (OPTION_TYPES.includes(type)) {
      const opts = (Array.isArray(f.options) ? f.options : [])
        .map((o) => String(o).trim().slice(0, 200))
        .filter(Boolean);
      field.options = [...new Set(opts)].slice(0, 100);
      if (!field.options.length) field.options = ['Option 1'];
    }
    return field;
  });
}

export function sanitizeSettings(input) {
  const s = input && typeof input === 'object' ? input : {};
  const pick = (k) => (s[k] === undefined ? DEFAULT_SETTINGS[k] : !!s[k]);
  const requireSignin = pick('requireSignin');
  const storageMode = s.storageMode === 'sheet' ? 'sheet' : 'firestore';

  // In sheet-only mode, one-response-per-user needs a unique respondent column —
  // we still store respondentUid in the sheet? No, sheet has no ID. So disable it.
  const oneResponsePerUser = storageMode === 'firestore' && requireSignin && pick('oneResponsePerUser');

  return {
    acceptResponses: pick('acceptResponses'),
    requireSignin,
    oneResponsePerUser,
    captcha: pick('captcha'),
    confirmationMessage: String(s.confirmationMessage ?? DEFAULT_SETTINGS.confirmationMessage).slice(0, 500),
    storageMode,
  };
}

export function sanitizeTheme(input) {
  const color = input && typeof input.color === 'string' ? input.color : '';
  return { color: HEX_RE.test(color) ? color : THEME_COLORS[0] || DEFAULT_THEME.color };
}

/* ------------------------------------------------------------------ validation */

export function validateAnswers(form, input) {
  const answers = {};
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};

  for (const f of form.fields) {
    let v = src[f.id];
    const empty =
      v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (f.required) errors[f.id] = 'This question is required.';
      continue;
    }

    switch (f.type) {
      case 'short':
      case 'long': {
        v = String(v);
        const max = f.type === 'short' ? 500 : 5000;
        if (v.length > max) errors[f.id] = `Please keep this under ${max} characters.`;
        break;
      }
      case 'email':
        v = String(v).trim();
        if (!EMAIL_RE.test(v) || v.length > 254) errors[f.id] = 'Enter a valid email address.';
        break;
      case 'number': {
        const n = Number(v);
        if (!Number.isFinite(n)) errors[f.id] = 'Enter a valid number.';
        else v = n;
        break;
      }
      case 'date':
        v = String(v);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) errors[f.id] = 'Enter a valid date.';
        break;
      case 'radio':
      case 'dropdown':
        v = String(v);
        if (!f.options?.includes(v)) errors[f.id] = 'Choose one of the options.';
        break;
      case 'checkbox':
        if (!Array.isArray(v) || !v.every((x) => f.options?.includes(x))) {
          errors[f.id] = 'Choose from the given options.';
        } else {
          v = [...new Set(v)];
        }
        break;
      case 'rating': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > 5) errors[f.id] = 'Choose a rating from 1 to 5.';
        else v = n;
        break;
      }
      default:
        break;
    }
    if (!errors[f.id]) answers[f.id] = v;
  }
  return { answers, errors };
}

/* ------------------------------------------------------------------ sheet rows */

export function buildHeaders(form) {
  const headers = ['Submitted at (UTC)'];
  if (form.settings?.requireSignin) headers.push('Respondent email');
  if (form.settings?.storageMode === 'sheet') headers.push('Row ID'); // NEW: unique row ID for sheet-only mode
  form.fields.forEach((f) => headers.push(f.label || 'Untitled question'));
  return headers;
}

function cell(field, v) {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.join(', ');
  if (field.type === 'number' || field.type === 'rating') {
    const n = Number(v);
    return Number.isFinite(n) ? n : String(v);
  }
  return String(v);
}

export function buildRow(form, resp) {
  const row = [new Date(resp.submittedAt).toISOString().replace('T', ' ').slice(0, 19)];
  if (form.settings?.requireSignin) row.push(resp.respondentEmail || '');
  if (form.settings?.storageMode === 'sheet') row.push(resp.rowId || genId('r')); // NEW
  form.fields.forEach((f) => row.push(cell(f, resp.answers?.[f.id])));
  return row;
}

/** Changes whenever the sheet columns would change. */
export function headerSignature(form) {
  return JSON.stringify([
    !!form.settings?.requireSignin,
    form.settings?.storageMode === 'sheet',
    form.fields.map((f) => [f.id, f.label]),
  ]);
}

export function toCsv(headers, rows) {
  const esc = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV formula-injection guard
    if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
}

/* ------------------------------------------------------------------ database */

export async function getOwnedForm(id, uid) {
  const snap = await db().collection('forms').doc(id).get();
  if (!snap.exists || snap.data().ownerId !== uid) throw new ApiError(404, 'Form not found.');
  return { id: snap.id, ...snap.data() };
}

export async function listResponses(formId, { limit = 10000, order = 'asc' } = {}) {
  const snap = await db()
    .collection('forms').doc(formId).collection('responses')
    .orderBy('submittedAt', order)
    .limit(limit)
    .get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/** Rewrite the whole Google Sheet from the responses stored in Firestore. */
export async function rebuildSheet(form, uid) {
  if (form.settings?.storageMode === 'sheet') {
    // In sheet-only mode, Firestore has no responses — can't rebuild.
    throw new ApiError(400, 'Re-sync is not available in Google Sheet-only mode.');
  }
  const auth = await getUserAuth(uid);
  if (!auth) throw new ApiError(400, 'Google Drive is not connected.');
  const responses = await listResponses(form.id);
  await writeAll(auth, form.sheetId, buildHeaders(form), responses.map((r) => buildRow(form, r)));
}

export async function deleteAllResponses(formRef) {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const snap = await formRef.collection('responses').limit(400).get();
    if (snap.empty) break;
    const batch = db().batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/**
 * Read responses from Google Sheet (sheet-only mode).
 * Returns [{ id: rowId, submittedAt, respondentEmail, answers }] shaped like Firestore responses.
 */
export async function readSheetResponses(form, uid, { limit = 500 } = {}) {
  const auth = await getUserAuth(uid);
  if (!auth) throw new ApiError(400, 'Google Drive is not connected.');

  const rows = await readSheet(auth, form.sheetId); // includes header row at index 0
  if (!rows.length) return [];

  const headers = rows[0];
  const body = rows.slice(1).slice(-limit); // last N rows

  // Column index mapping
  const idx = {
    submittedAt: headers.findIndex((h) => h === 'Submitted at (UTC)'),
    email: headers.findIndex((h) => h === 'Respondent email'),
    rowId: headers.findIndex((h) => h === 'Row ID'),
  };

  // Field column offset: first non-field columns
  let fieldStart = 1; // submittedAt
  if (form.settings?.requireSignin) fieldStart += 1;
  if (form.settings?.storageMode === 'sheet') fieldStart += 1;

  const fieldCols = form.fields.map((f, i) => ({ field: f, col: fieldStart + i }));

  return body.map((row) => {
    const answers = {};
    fieldCols.forEach(({ field, col }) => {
      const raw = row[col];
      if (raw === undefined || raw === '') return;
      if (field.type === 'checkbox') {
        answers[field.id] = String(raw).split(',').map((s) => s.trim()).filter(Boolean);
      } else if (field.type === 'number' || field.type === 'rating') {
        const n = Number(raw);
        answers[field.id] = Number.isFinite(n) ? n : raw;
      } else {
        answers[field.id] = raw;
      }
    });

    const iso = idx.submittedAt >= 0 ? row[idx.submittedAt] : '';
    const submittedAt = iso ? new Date(iso.replace(' ', 'T') + 'Z').getTime() : Date.now();

    return {
      id: idx.rowId >= 0 ? row[idx.rowId] : String(submittedAt),
      submittedAt,
      respondentEmail: idx.email >= 0 ? row[idx.email] || null : null,
      answers,
      sheetSynced: true,
    };
  }).reverse(); // newest first
}

/**
 * Delete a row from Google Sheet by rowId (sheet-only mode).
 * Returns true if deleted, false if not found.
 */
export async function deleteSheetResponse(form, uid, rowId) {
  const auth = await getUserAuth(uid);
  if (!auth) throw new ApiError(400, 'Google Drive is not connected.');

  const rows = await readSheet(auth, form.sheetId);
  if (!rows.length) return false;

  const headers = rows[0];
  const rowIdCol = headers.findIndex((h) => h === 'Row ID');
  if (rowIdCol < 0) throw new ApiError(400, 'This sheet does not support deleting rows.');

  // Find data row (1-based sheet row: header=1, first data=2)
  const dataIndex = rows.slice(1).findIndex((r) => r[rowIdCol] === rowId);
  if (dataIndex < 0) return false;
  const sheetRow = dataIndex + 2;

  const { google } = await import('googleapis');
  const sheets = google.sheets({ version: 'v4', auth });
  const meta = await sheets.spreadsheets.get({ spreadsheetId: form.sheetId });
  const tab = meta.data.sheets.find((s) => s.properties.title === SHEET_TAB);
  const sheetId = tab?.properties?.sheetId ?? 0;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: form.sheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: sheetRow - 1,
              endIndex: sheetRow,
            },
          },
        },
      ],
    },
  });
  return true;
}









// // Form helpers (server only): sanitising input, validating answers, building sheet rows.
// import { db } from './firebaseAdmin';
// import { ApiError } from './server';
// import { getUserAuth, writeAll } from './google';
// import { FIELD_TYPES, OPTION_TYPES, DEFAULT_SETTINGS, DEFAULT_THEME, THEME_COLORS, genId } from './shared';

// const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// const HEX_RE = /^#[0-9a-fA-F]{6}$/;

// /* ------------------------------------------------------------------ sanitising */

// export function sanitizeFields(input) {
//   if (!Array.isArray(input)) return [];
//   const seen = new Set();
//   return input.slice(0, 100).map((raw) => {
//     const f = raw && typeof raw === 'object' ? raw : {};
//     const type = FIELD_TYPES.some((t) => t.type === f.type) ? f.type : 'short';
//     let id = typeof f.id === 'string' && /^[a-zA-Z0-9_-]{3,40}$/.test(f.id) ? f.id : genId('f');
//     if (seen.has(id)) id = genId('f');
//     seen.add(id);

//     const field = {
//       id,
//       type,
//       label: String(f.label ?? '').slice(0, 300),
//       description: String(f.description ?? '').slice(0, 500),
//       required: !!f.required,
//     };
//     if (OPTION_TYPES.includes(type)) {
//       const opts = (Array.isArray(f.options) ? f.options : [])
//         .map((o) => String(o).trim().slice(0, 200))
//         .filter(Boolean);
//       field.options = [...new Set(opts)].slice(0, 100);
//       if (!field.options.length) field.options = ['Option 1'];
//     }
//     return field;
//   });
// }

// export function sanitizeSettings(input) {
//   const s = input && typeof input === 'object' ? input : {};
//   const pick = (k) => (s[k] === undefined ? DEFAULT_SETTINGS[k] : !!s[k]);
//   const requireSignin = pick('requireSignin');
//   return {
//     acceptResponses: pick('acceptResponses'),
//     requireSignin,
//     oneResponsePerUser: requireSignin && pick('oneResponsePerUser'),
//     captcha: pick('captcha'),
//     confirmationMessage: String(s.confirmationMessage ?? DEFAULT_SETTINGS.confirmationMessage).slice(0, 500),
//   };
// }

// export function sanitizeTheme(input) {
//   const color = input && typeof input.color === 'string' ? input.color : '';
//   return { color: HEX_RE.test(color) ? color : THEME_COLORS[0] || DEFAULT_THEME.color };
// }

// /* ------------------------------------------------------------------ validation */

// export function validateAnswers(form, input) {
//   const answers = {};
//   const errors = {};
//   const src = input && typeof input === 'object' ? input : {};

//   for (const f of form.fields) {
//     let v = src[f.id];
//     const empty =
//       v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
//     if (empty) {
//       if (f.required) errors[f.id] = 'This question is required.';
//       continue;
//     }

//     switch (f.type) {
//       case 'short':
//       case 'long': {
//         v = String(v);
//         const max = f.type === 'short' ? 500 : 5000;
//         if (v.length > max) errors[f.id] = `Please keep this under ${max} characters.`;
//         break;
//       }
//       case 'email':
//         v = String(v).trim();
//         if (!EMAIL_RE.test(v) || v.length > 254) errors[f.id] = 'Enter a valid email address.';
//         break;
//       case 'number': {
//         const n = Number(v);
//         if (!Number.isFinite(n)) errors[f.id] = 'Enter a valid number.';
//         else v = n;
//         break;
//       }
//       case 'date':
//         v = String(v);
//         if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) errors[f.id] = 'Enter a valid date.';
//         break;
//       case 'radio':
//       case 'dropdown':
//         v = String(v);
//         if (!f.options?.includes(v)) errors[f.id] = 'Choose one of the options.';
//         break;
//       case 'checkbox':
//         if (!Array.isArray(v) || !v.every((x) => f.options?.includes(x))) {
//           errors[f.id] = 'Choose from the given options.';
//         } else {
//           v = [...new Set(v)];
//         }
//         break;
//       case 'rating': {
//         const n = Number(v);
//         if (!Number.isInteger(n) || n < 1 || n > 5) errors[f.id] = 'Choose a rating from 1 to 5.';
//         else v = n;
//         break;
//       }
//       default:
//         break;
//     }
//     if (!errors[f.id]) answers[f.id] = v;
//   }
//   return { answers, errors };
// }

// /* ------------------------------------------------------------------ sheet rows */

// export function buildHeaders(form) {
//   const headers = ['Submitted at (UTC)'];
//   if (form.settings?.requireSignin) headers.push('Respondent email');
//   form.fields.forEach((f) => headers.push(f.label || 'Untitled question'));
//   return headers;
// }

// function cell(field, v) {
//   if (v === undefined || v === null) return '';
//   if (Array.isArray(v)) return v.join(', ');
//   if (field.type === 'number' || field.type === 'rating') {
//     const n = Number(v);
//     return Number.isFinite(n) ? n : String(v);
//   }
//   return String(v);
// }

// export function buildRow(form, resp) {
//   const row = [new Date(resp.submittedAt).toISOString().replace('T', ' ').slice(0, 19)];
//   if (form.settings?.requireSignin) row.push(resp.respondentEmail || '');
//   form.fields.forEach((f) => row.push(cell(f, resp.answers?.[f.id])));
//   return row;
// }

// /** Changes whenever the sheet columns would change. */
// export function headerSignature(form) {
//   return JSON.stringify([
//     !!form.settings?.requireSignin,
//     form.fields.map((f) => [f.id, f.label]),
//   ]);
// }

// export function toCsv(headers, rows) {
//   const esc = (v) => {
//     let s = String(v ?? '');
//     if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV formula-injection guard
//     if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
//     return s;
//   };
//   return '﻿' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
// }

// /* ------------------------------------------------------------------ database */

// export async function getOwnedForm(id, uid) {
//   const snap = await db().collection('forms').doc(id).get();
//   if (!snap.exists || snap.data().ownerId !== uid) throw new ApiError(404, 'Form not found.');
//   return { id: snap.id, ...snap.data() };
// }

// export async function listResponses(formId, { limit = 10000, order = 'asc' } = {}) {
//   const snap = await db()
//     .collection('forms').doc(formId).collection('responses')
//     .orderBy('submittedAt', order)
//     .limit(limit)
//     .get();
//   return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
// }

// /** Rewrite the whole Google Sheet from the responses stored in Firestore. */
// export async function rebuildSheet(form, uid) {
//   const auth = await getUserAuth(uid);
//   if (!auth) throw new ApiError(400, 'Google Drive is not connected.');
//   const responses = await listResponses(form.id);
//   await writeAll(auth, form.sheetId, buildHeaders(form), responses.map((r) => buildRow(form, r)));
// }

// export async function deleteAllResponses(formRef) {
//   // eslint-disable-next-line no-constant-condition
//   while (true) {
//     const snap = await formRef.collection('responses').limit(400).get();
//     if (snap.empty) break;
//     const batch = db().batch();
//     snap.docs.forEach((d) => batch.delete(d.ref));
//     await batch.commit();
//   }
// }
