// Form helpers (server only): sanitising input, validating answers, building sheet rows.
import { db } from './firebaseAdmin';
import { ApiError } from './server';
import { getUserAuth, writeAll, readSheet, SHEET_TAB } from './google';
import { FIELD_TYPES, OPTION_TYPES, DEFAULT_SETTINGS, DEFAULT_THEME, THEME_COLORS, FORM_THEMES, genId } from './shared';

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
      required: type === 'section' ? false : !!f.required,
    };
    if (typeof f.imageUrl === 'string' && /^https?:\/\//i.test(f.imageUrl.trim())) {
      field.imageUrl = f.imageUrl.trim().slice(0, 1000);
    }
    if (typeof f.imageDriveId === 'string' && f.imageDriveId.trim()) {
      field.imageDriveId = f.imageDriveId.trim().slice(0, 200);
    }
    if (OPTION_TYPES.includes(type)) {
      const opts = (Array.isArray(f.options) ? f.options : [])
        .map((o) => String(o).trim().slice(0, 200))
        .filter(Boolean);
      field.options = [...new Set(opts)].slice(0, 100);
      if (!field.options.length) field.options = ['Option 1'];
    }
    if (type === 'file') {
      const mb = Number(f.maxSizeMb);
      field.maxSizeMb = Number.isFinite(mb) ? Math.min(25, Math.max(1, Math.round(mb))) : 5;
      field.allowedFileTypes = ['all', 'image', 'doc'].includes(f.allowedFileTypes)
        ? f.allowedFileTypes
        : 'all';
    }
    if (type === 'scale') {
      const sMax = Number(f.scaleMax);
      field.scaleMax = sMax === 10 ? 10 : 5;
      field.scaleMinLabel = String(f.scaleMinLabel ?? '').slice(0, 60);
      field.scaleMaxLabel = String(f.scaleMaxLabel ?? '').slice(0, 60);
    }
    if (type === 'location') {
      field.locationMode = f.locationMode === 'current_only' ? 'current_only' : 'any';
    }
    if (type === 'payment') {
      field.upiId = String(f.upiId ?? '').trim().slice(0, 120);
      field.payeeName = String(f.payeeName ?? '').trim().slice(0, 80);
      field.paymentNote = String(f.paymentNote ?? '').trim().slice(0, 80);
      field.amountMode = f.amountMode === 'custom' ? 'custom' : 'fixed';
      const amt = Number(f.amount);
      field.amount = Number.isFinite(amt) && amt > 0 ? Math.min(10000000, Number(amt.toFixed(2))) : 100;
      field.proofMode = ['either', 'transaction', 'screenshot', 'both'].includes(f.proofMode)
        ? f.proofMode
        : 'either';
    }
    return field;
  });
}

export function sanitizeSettings(input) {
  const s = input && typeof input === 'object' ? input : {};
  const pick = (k) => (s[k] === undefined ? DEFAULT_SETTINGS[k] : !!s[k]);
  const requireSignin = pick('requireSignin');
  const storageMode = s.storageMode === 'firestore' ? 'firestore' : 'sheet';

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
  const style =
    input && typeof input.style === 'string' && FORM_THEMES.some((t) => t.key === input.style)
      ? input.style
      : DEFAULT_THEME.style;
  return {
    color: HEX_RE.test(color) ? color : THEME_COLORS[0] || DEFAULT_THEME.color,
    style,
  };
}

/* ------------------------------------------------------------------ validation */

export function validateAnswers(form, input) {
  const answers = {};
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};

  for (const f of form.fields) {
    if (f.type === 'section') continue;
    let v = src[f.id];
    const empty =
      v === undefined ||
      v === null ||
      v === '' ||
      (Array.isArray(v) && v.length === 0) ||
      (f.type === 'payment' &&
        typeof v === 'object' &&
        !String(v.transactionId || '').trim() &&
        !v.screenshot?.url &&
        !(f.amountMode === 'custom' && Number(v.amount) > 0));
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
      case 'phone': {
        v = String(v).trim();
        const digits = v.replace(/\D/g, '');
        if (digits.length < 7 || digits.length > 15) errors[f.id] = 'Enter a valid phone number.';
        break;
      }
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
      case 'time':
        v = String(v);
        if (!/^\d{2}:\d{2}$/.test(v)) errors[f.id] = 'Enter a valid time (HH:MM).';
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
      case 'scale': {
        const sMax = f.scaleMax === 10 ? 10 : 5;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1 || n > sMax) errors[f.id] = `Choose a value between 1 and ${sMax}.`;
        else v = n;
        break;
      }
      case 'file': {
        if (!v || typeof v !== 'object' || typeof v.url !== 'string' || !/^https?:\/\//i.test(v.url)) {
          errors[f.id] = 'Upload a valid file.';
        } else {
          const maxBytes = (f.maxSizeMb || 5) * 1024 * 1024;
          const sz = Number(v.size || 0);
          if (sz > maxBytes) {
            errors[f.id] = `File must be smaller than ${f.maxSizeMb || 5} MB.`;
          } else {
            v = {
              url: String(v.url).slice(0, 1000),
              ...(v.fileId ? { fileId: String(v.fileId).slice(0, 200) } : {}),
              name: String(v.name || 'Uploaded file').slice(0, 200),
              size: Number.isFinite(sz) ? sz : 0,
              ...(v.mimeType ? { mimeType: String(v.mimeType).slice(0, 120) } : {}),
            };
          }
        }
        break;
      }
      case 'location': {
        let lat = null;
        let lng = null;
        let label = '';
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          lat = Number(v.lat);
          lng = Number(v.lng);
          if (v.label) label = String(v.label).trim().slice(0, 200);
        } else if (typeof v === 'string') {
          const m = v.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
          if (m) {
            lat = Number(m[1]);
            lng = Number(m[2]);
          }
        }
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          errors[f.id] = 'Pick a valid location on the map or use current location.';
        } else {
          v = {
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            ...(label ? { label } : {}),
          };
        }
        break;
      }
      case 'payment': {
        if (!v || typeof v !== 'object' || Array.isArray(v)) {
          errors[f.id] = 'Please complete the payment details.';
          break;
        }
        const amt = f.amountMode === 'custom' ? Number(v.amount) : Number(f.amount || v.amount);
        if (!Number.isFinite(amt) || amt <= 0 || amt > 10000000) {
          errors[f.id] = 'Enter a valid payment amount greater than 0.';
          break;
        }
        const txn = String(v.transactionId || '').trim().slice(0, 100);
        const hasTxn = txn.length >= 4;
        const shot = v.screenshot && typeof v.screenshot === 'object' ? v.screenshot : null;
        const hasShot = !!(shot && typeof shot.url === 'string' && /^https?:\/\//i.test(shot.url));
        const mode = f.proofMode || 'either';
        if (mode === 'transaction' && !hasTxn) {
          errors[f.id] = 'Please enter your Transaction ID / UTR.';
        } else if (mode === 'screenshot' && !hasShot) {
          errors[f.id] = 'Please upload your payment screenshot.';
        } else if (mode === 'both' && (!hasTxn || !hasShot)) {
          errors[f.id] = 'Please enter Transaction ID and upload payment screenshot.';
        } else if (mode === 'either' && !hasTxn && !hasShot) {
          errors[f.id] = 'Please enter Transaction ID / UTR or upload payment screenshot.';
        } else {
          v = {
            amount: Number(amt.toFixed(2)),
            currency: 'INR',
            upiId: String(f.upiId || v.upiId || '').trim().slice(0, 120),
            ...(txn ? { transactionId: txn } : {}),
            ...(hasShot
              ? {
                  screenshot: {
                    url: String(shot.url).slice(0, 1000),
                    ...(shot.fileId ? { fileId: String(shot.fileId).slice(0, 200) } : {}),
                    name: String(shot.name || 'Payment screenshot').slice(0, 200),
                    size: Number.isFinite(Number(shot.size)) ? Number(shot.size) : 0,
                    ...(shot.mimeType ? { mimeType: String(shot.mimeType).slice(0, 120) } : {}),
                  },
                }
              : {}),
          };
        }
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
  if (form.settings?.storageMode === 'sheet') headers.push('Row ID');
  (form.fields || []).filter((f) => f.type !== 'section').forEach((f) => headers.push(f.label || 'Untitled question'));
  return headers;
}

function cell(field, v) {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.join(', ');
  if (field.type === 'file' && v && typeof v === 'object') {
    return v.url ? `${v.name || 'File'} (${v.url})` : String(v.name || '');
  }
  if (field.type === 'location' && v && typeof v === 'object') {
    const coords = `${Number(v.lat).toFixed(5)}, ${Number(v.lng).toFixed(5)}`;
    return v.label ? `${v.label} (${coords})` : coords;
  }
  if (field.type === 'payment' && v && typeof v === 'object') {
    const parts = [];
    if (v.amount !== undefined && v.amount !== null && v.amount !== '') {
      parts.push(`INR ${Number(v.amount).toFixed(2).replace(/\.00$/, '')}`);
    }
    if (v.transactionId) parts.push(`UTR: ${v.transactionId}`);
    if (v.screenshot?.url) parts.push(`Screenshot (${v.screenshot.url})`);
    return parts.join(' | ');
  }
  if (field.type === 'number' || field.type === 'rating' || field.type === 'scale') {
    const n = Number(v);
    return Number.isFinite(n) ? n : String(v);
  }
  return String(v);
}

export function buildRow(form, resp) {
  const row = [new Date(resp.submittedAt).toISOString().replace('T', ' ').slice(0, 19)];
  if (form.settings?.requireSignin) row.push(resp.respondentEmail || '');
  if (form.settings?.storageMode === 'sheet') row.push(resp.rowId || resp.id || genId('r'));
  (form.fields || []).filter((f) => f.type !== 'section').forEach((f) => row.push(cell(f, resp.answers?.[f.id])));
  return row;
}

function normalizeHeaderName(h) {
  return String(h ?? '').trim().toLowerCase();
}

function findMetaHeaderIndices(headers, form = null) {
  const norm = headers.map(normalizeHeaderName);
  const questionLabels = new Set(
    (form?.fields || [])
      .filter((f) => f.type !== 'section')
      .map((f) => normalizeHeaderName(f.label || 'Untitled question'))
  );

  let submittedAt = norm.findIndex(
    (l) => l === 'submitted at (utc)' || l === 'submitted at' || l === 'timestamp'
  );
  if (submittedAt < 0) {
    submittedAt = norm.findIndex(
      (l, i) => i <= 2 && l.includes('submitted') && !questionLabels.has(l)
    );
  }

  let email = norm.findIndex(
    (l) => l === 'respondent email' || (l.includes('email') && l.includes('respondent'))
  );
  if (email < 0 && form?.settings?.requireSignin) {
    email = norm.findIndex((l, i) => i <= 2 && l === 'email');
  }

  let rowId = norm.findIndex((l) => l === 'row id');
  if (rowId < 0 && (!form || form.settings?.storageMode === 'sheet')) {
    rowId = norm.findIndex((l, i) => i <= 2 && l === 'id' && !questionLabels.has(l));
  }

  return { submittedAt, email, rowId };
}

/**
 * Match form answer fields to actual spreadsheet columns by header label,
 * falling back to positional columns only for unmatched fields after metadata columns.
 */
export function matchSheetFieldColumns(form, headers) {
  const answerFields = (form.fields || []).filter((f) => f.type !== 'section');
  const idx = findMetaHeaderIndices(headers, form);
  const metaCols = new Set([idx.submittedAt, idx.email, idx.rowId].filter((i) => i >= 0));
  const usedCols = new Set(metaCols);
  const matched = new Map();

  for (const field of answerFields) {
    const target = normalizeHeaderName(field.label || 'Untitled question');
    const col = headers.findIndex((h, cIdx) => !usedCols.has(cIdx) && normalizeHeaderName(h) === target);
    if (col >= 0) {
      matched.set(field.id, col);
      usedCols.add(col);
    }
  }

  const unmatchedFields = answerFields.filter((f) => !matched.has(f.id));
  if (unmatchedFields.length) {
    const metaMax = metaCols.size ? Math.max(...metaCols) + 1 : 1;
    const remainingCols = [];
    for (let c = metaMax; c < headers.length; c++) {
      if (!usedCols.has(c)) remainingCols.push(c);
    }
    if (matched.size === 0 || unmatchedFields.length === remainingCols.length) {
      unmatchedFields.forEach((f, i) => {
        if (i < remainingCols.length) matched.set(f.id, remainingCols[i]);
      });
    }
  }

  return {
    idx,
    fieldCols: answerFields
      .filter((f) => matched.has(f.id))
      .map((f) => ({ field: f, col: matched.get(f.id) })),
  };
}

/** Build a row aligned to an existing sheet's actual header row. */
export function buildRowForHeaders(form, resp, actualHeaders) {
  if (!Array.isArray(actualHeaders) || !actualHeaders.length) {
    return buildRow(form, resp);
  }
  const { idx, fieldCols } = matchSheetFieldColumns(form, actualHeaders);
  const row = new Array(actualHeaders.length).fill('');
  if (idx.submittedAt >= 0) {
    row[idx.submittedAt] = new Date(resp.submittedAt).toISOString().replace('T', ' ').slice(0, 19);
  }
  if (idx.email >= 0) {
    row[idx.email] = resp.respondentEmail || '';
  }
  if (idx.rowId >= 0) {
    row[idx.rowId] = resp.rowId || resp.id || genId('r');
  }
  for (const { field, col } of fieldCols) {
    row[col] = cell(field, resp.answers?.[field.id]);
  }
  return row;
}

function parseSheetTimestamp(raw, fallbackMs) {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw > 1e12) return Math.round(raw);
    if (raw > 20000 && raw < 100000) return Math.round((raw - 25569) * 86400 * 1000);
  }
  const s = String(raw ?? '').trim();
  if (!s) return fallbackMs;
  if (/^\d{12,}$/.test(s)) return Number(s);
  const isoCandidate = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(s)
    ? `${s.replace(' ', 'T')}Z`
    : s;
  const ms = Date.parse(isoCandidate);
  return Number.isFinite(ms) ? ms : fallbackMs;
}

function normalizeAnswerForCompare(field, v) {
  if (v === undefined || v === null || v === '') return '';
  if (Array.isArray(v)) {
    return v.map((x) => String(x).trim()).filter(Boolean).join(', ');
  }
  if (field?.type === 'file' && typeof v === 'object') {
    return `${String(v.name || '').trim()}|${String(v.url || '').trim()}`;
  }
  if (field?.type === 'location' && typeof v === 'object' && v.lat !== undefined && v.lng !== undefined) {
    return `${Number(v.lat).toFixed(5)},${Number(v.lng).toFixed(5)}`;
  }
  if (field?.type === 'payment' && typeof v === 'object') {
    return `${v.amount ?? ''}|${String(v.transactionId || '').trim()}|${String(v.screenshot?.url || '').trim()}`;
  }
  return String(v).trim();
}

function isSameSubmission(a, b, form) {
  const tsA = Number(a.submittedAt || 0);
  const tsB = Number(b.submittedAt || 0);
  if (!tsA || !tsB || Math.abs(tsA - tsB) > 2500) return false;

  const emailA = String(a.respondentEmail || '').trim().toLowerCase();
  const emailB = String(b.respondentEmail || '').trim().toLowerCase();
  if (emailA && emailB && emailA !== emailB) return false;

  const fields = (form?.fields || []).filter((f) => f.type !== 'section');
  let hasComparedContent = false;
  for (const f of fields) {
    const valA = normalizeAnswerForCompare(f, a.answers?.[f.id]);
    const valB = normalizeAnswerForCompare(f, b.answers?.[f.id]);
    if (valA !== valB) return false;
    if (valA !== '') hasComparedContent = true;
  }
  return hasComparedContent || (!!emailA && emailA === emailB) || Math.floor(tsA / 1000) === Math.floor(tsB / 1000);
}

/** Merge Firestore and Sheet responses without duplicating the same submission under different IDs. */
export function mergeResponses(cloudList = [], sheetList = [], form = null) {
  const byId = new Map();
  for (const r of cloudList) {
    if (r?.id) byId.set(r.id, r);
  }

  const cloudValues = [...byId.values()];
  for (const s of sheetList) {
    if (!s?.id) continue;
    if (byId.has(s.id)) {
      const existing = byId.get(s.id);
      byId.set(s.id, { ...s, ...existing, sheetSynced: true });
      continue;
    }
    const dup = cloudValues.find((c) => isSameSubmission(c, s, form));
    if (dup) {
      byId.set(dup.id, { ...s, ...dup, sheetSynced: true });
      continue;
    }
    byId.set(s.id, s);
  }

  return [...byId.values()].sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
}

/** Changes whenever the sheet columns would change. */
export function headerSignature(form) {
  return JSON.stringify([
    !!form.settings?.requireSignin,
    form.settings?.storageMode === 'sheet',
    (form.fields || []).filter((f) => f.type !== 'section').map((f) => [f.id, f.label]),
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

/** Parse raw Google Sheet rows (header at index 0) into response objects (newest first). */
export function parseSheetRows(form, rows, { limit = 500 } = {}) {
  if (!Array.isArray(rows) || !rows.length) return [];

  const headers = rows[0].map((h) => String(h ?? '').trim());
  const dataRows = rows.slice(1);
  const startOffset = Math.max(0, dataRows.length - limit);
  const body = dataRows.slice(startOffset);

  const { idx, fieldCols } = matchSheetFieldColumns(form, headers);
  const nowMs = Date.now();
  const parsed = [];

  body.forEach((row, bodyIdx) => {
    if (!Array.isArray(row) || row.every((c) => c === undefined || c === null || String(c).trim() === '')) {
      return;
    }
    const answers = {};
    fieldCols.forEach(({ field, col }) => {
      let raw = row[col];
      if (raw === undefined || raw === null || raw === '') return;
      if (typeof raw === 'string' && raw.startsWith("'") && raw.length > 1 && /^[=+\-@\t\r]/.test(raw.slice(1))) {
        raw = raw.slice(1);
      }
      if (field.type === 'checkbox') {
        answers[field.id] = String(raw).split(',').map((s) => s.trim()).filter(Boolean);
      } else if (field.type === 'number' || field.type === 'rating' || field.type === 'scale') {
        const n = Number(raw);
        answers[field.id] = Number.isFinite(n) ? n : raw;
      } else if (field.type === 'file') {
        const m = String(raw).match(/^(.*?)\s*\((https?:\/\/[^\s)]+)\)\s*$/);
        answers[field.id] = m
          ? { name: m[1].trim() || 'Uploaded file', url: m[2].trim() }
          : { name: 'Uploaded file', url: String(raw).trim() };
      } else if (field.type === 'location') {
        const m = String(raw).match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
        answers[field.id] = m
          ? { lat: Number(m[1]), lng: Number(m[2]), label: String(raw).replace(/\s*\([^)]*\)\s*$/, '').trim() }
          : raw;
      } else if (field.type === 'payment') {
        const s = String(raw);
        const amtM = s.match(/(?:INR|₹)\s*(\d+(?:\.\d+)?)/i);
        const utrM = s.match(/UTR:\s*([^|]+)/i);
        const urlM = s.match(/(?:Screenshot|Receipt)\s*\((https?:\/\/[^\s)]+)\)/i);
        answers[field.id] = {
          ...(amtM ? { amount: Number(amtM[1]), currency: 'INR' } : {}),
          ...(utrM ? { transactionId: utrM[1].trim() } : {}),
          ...(urlM ? { screenshot: { name: 'Payment screenshot', url: urlM[1].trim() } } : {}),
        };
      } else {
        answers[field.id] = raw;
      }
    });

    const rowNum = startOffset + bodyIdx;
    const fallbackTs = nowMs - (dataRows.length - rowNum) * 1000;
    const rawTs = idx.submittedAt >= 0 ? row[idx.submittedAt] : '';
    const submittedAt = parseSheetTimestamp(rawTs, fallbackTs);
    const rawRid = idx.rowId >= 0 ? String(row[idx.rowId] ?? '').trim() : '';
    const rawEmail = idx.email >= 0 ? String(row[idx.email] ?? '').trim() : '';

    parsed.push({
      id: rawRid || `sheet_${submittedAt}_${rowNum}`,
      submittedAt,
      respondentEmail: rawEmail || null,
      answers,
      sheetSynced: true,
    });
  });

  return parsed.reverse(); // newest first
}

/**
 * Read responses from Google Sheet (sheet-only mode).
 * Returns [{ id: rowId, submittedAt, respondentEmail, answers }] shaped like Firestore responses.
 */
export async function readSheetResponses(form, uid, { limit = 500 } = {}) {
  const auth = await getUserAuth(uid);
  if (!auth) throw new ApiError(400, 'Google Drive is not connected.');

  const rows = await readSheet(auth, form.sheetId); // includes header row at index 0
  return parseSheetRows(form, rows, { limit });
}

/**
 * Re-align existing Google Sheet columns when form fields or settings change in sheet mode
 * (or when switching between firestore and sheet modes), preserving existing answers and Row IDs.
 */
export async function syncSheetHeaders(previousForm, updatedForm, uid) {
  if (!updatedForm.sheetId) return;
  const auth = await getUserAuth(uid);
  if (!auth) throw new ApiError(400, 'Google Drive is not connected.');

  const rawRows = await readSheet(auth, updatedForm.sheetId);
  const existing = parseSheetRows(previousForm, rawRows, { limit: 10000 }).reverse(); // chronological oldest-first
  const cloudDocs = await listResponses(updatedForm.id, { limit: 10000, order: 'asc' }).catch(() => []);

  const normalizedRows = existing.map((r) => {
    let stableId = r.id;
    if (stableId.startsWith('sheet_')) {
      const matchedCloud = cloudDocs.find((c) => isSameSubmission(c, r, previousForm));
      stableId = matchedCloud?.id || genId('r');
    }
    return {
      ...r,
      id: stableId,
      rowId: stableId,
    };
  });

  await writeAll(
    auth,
    updatedForm.sheetId,
    buildHeaders(updatedForm),
    normalizedRows.map((r) => buildRow(updatedForm, r))
  );
}

/**
 * Copy sheet-only responses into Firestore before switching from sheet mode to firestore mode,
 * preventing rebuildSheet from wiping sheet-only responses and avoiding duplicates.
 */
export async function migrateSheetResponsesToFirestore(previousForm, uid) {
  if (!previousForm.sheetId) return;
  const auth = await getUserAuth(uid);
  if (!auth) throw new ApiError(400, 'Google Drive is not connected.');

  const rawRows = await readSheet(auth, previousForm.sheetId);
  const sheetRows = parseSheetRows(previousForm, rawRows, { limit: 10000 });
  if (!sheetRows.length) return;

  const cloudDocs = await listResponses(previousForm.id, { limit: 10000, order: 'asc' }).catch(() => []);
  const col = db().collection('forms').doc(previousForm.id).collection('responses');
  const existingIds = new Set(cloudDocs.map((c) => c.id));

  let batch = db().batch();
  let ops = 0;
  for (const s of sheetRows) {
    if (existingIds.has(s.id)) continue;
    if (cloudDocs.some((c) => isSameSubmission(c, s, previousForm))) continue;
    const docRef = s.id && !s.id.startsWith('sheet_') ? col.doc(s.id) : col.doc();
    batch.set(docRef, {
      submittedAt: s.submittedAt || Date.now(),
      answers: s.answers || {},
      respondentUid: null,
      respondentEmail: s.respondentEmail || null,
      sheetSynced: true,
    });
    ops++;
    if (ops >= 400) {
      await batch.commit();
      batch = db().batch();
      ops = 0;
    }
  }
  if (ops > 0) await batch.commit();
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

  const headers = rows[0].map((h) => String(h ?? '').trim());
  const { rowId: rowIdCol } = findMetaHeaderIndices(headers);
  if (rowIdCol < 0) throw new ApiError(400, 'This sheet does not support deleting rows.');

  // Find data row (1-based sheet row: header=1, first data=2)
  const dataIndex = rows.slice(1).findIndex((r) => String(r[rowIdCol] ?? '').trim() === rowId);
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
// import { FIELD_TYPES, OPTION_TYPES, DEFAULT_SETTINGS, DEFAULT_THEME, THEME_COLORS, FORM_THEMES, genId } from './shared';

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
