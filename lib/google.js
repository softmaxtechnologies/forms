// Google Drive + Sheets helpers (server only).
// Each Softmax user connects THEIR OWN Google account once (OAuth). Sheets are created
// inside that user's Drive, so only they (and whoever they share it with) can open them.
import { Readable } from 'stream';
import { google } from 'googleapis';
import { db } from './firebaseAdmin';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
];

export const SHEET_TAB = 'Responses';

export function appUrl(req) {
  if (req) {
    try {
      const fwdHost = req.headers?.get?.('x-forwarded-host') || req.headers?.get?.('host');
      const fwdProto = req.headers?.get?.('x-forwarded-proto');
      if (fwdHost) {
        const proto = fwdProto || (fwdHost.includes('localhost') || fwdHost.startsWith('127.0.0.1') ? 'http' : 'https');
        return `${proto}://${fwdHost}`.replace(/\/$/, '');
      }
      if (req.url) {
        const u = new URL(req.url);
        if (u.origin && u.origin !== 'null') return u.origin.replace(/\/$/, '');
      }
    } catch {
      /* fallback below */
    }
  }
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

export function newOAuthClient(reqOrRedirectUri, explicitRedirectUri) {
  let redirectUri = explicitRedirectUri;
  if (!redirectUri) {
    redirectUri =
      typeof reqOrRedirectUri === 'string'
        ? reqOrRedirectUri
        : `${appUrl(reqOrRedirectUri)}/api/google/callback`;
  }
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );
}

/** Returns an authorised OAuth client for a user, or null if they have not connected Google. */
export async function getUserAuth(uid) {
  const snap = await db().collection('private').doc(uid).get();
  const token = snap.exists ? snap.data().googleRefreshToken : null;
  if (!token) return null;
  const client = newOAuthClient();
  client.setCredentials({ refresh_token: token });
  return client;
}

export async function createSheet(auth, title, headers) {
  const sheets = google.sheets({ version: 'v4', auth });
  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: `${title} (Softmax Forms)`.slice(0, 200) },
      sheets: [{ properties: { title: SHEET_TAB, gridProperties: { frozenRowCount: 1 } } }],
    },
    fields: 'spreadsheetId,spreadsheetUrl,sheets.properties.sheetId',
  });
  const spreadsheetId = created.data.spreadsheetId;
  const tabId = created.data.sheets?.[0]?.properties?.sheetId ?? 0;

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${SHEET_TAB}!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: [headers] },
  });

  await styleHeader(sheets, spreadsheetId, tabId).catch(() => {});
  return { spreadsheetId, url: created.data.spreadsheetUrl };
}

async function styleHeader(sheets, spreadsheetId, sheetId) {
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                textFormat: { bold: true },
                backgroundColor: { red: 0.93, green: 0.91, blue: 1 },
              },
            },
            fields: 'userEnteredFormat(textFormat,backgroundColor)',
          },
        },
      ],
    },
  });
}

async function resolveTabTitle(sheets, spreadsheetId) {
  try {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'sheets.properties.title',
    });
    const list = meta.data?.sheets || [];
    const exact = list.find(
      (s) => String(s?.properties?.title || '').toLowerCase() === SHEET_TAB.toLowerCase()
    );
    return exact?.properties?.title || list[0]?.properties?.title || SHEET_TAB;
  } catch {
    return SHEET_TAB;
  }
}

/** Append ONE response row at the bottom of the sheet. */
export async function appendRow(auth, spreadsheetId, row) {
  const sheets = google.sheets({ version: 'v4', auth });
  const tab = await resolveTabTitle(sheets, spreadsheetId);
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `'${tab.replace(/'/g, "''")}'!A1`,
    valueInputOption: 'RAW', // RAW => text like "=SUM(..)" is stored as text, never as a formula
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
}

/** Replace the whole tab with header + rows (used when questions change or a row is deleted). */
export async function writeAll(auth, spreadsheetId, headers, rows) {
  const sheets = google.sheets({ version: 'v4', auth });
  const tab = await resolveTabTitle(sheets, spreadsheetId);
  const quoted = `'${tab.replace(/'/g, "''")}'`;
  await sheets.spreadsheets.values.clear({ spreadsheetId, range: quoted });
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${quoted}!A1`,
    valueInputOption: 'RAW',
    requestBody: { values: [headers, ...rows] },
  });
}

/** Read only the header row (row 1) from the Responses tab. */
export async function readSheetHeaders(auth, spreadsheetId) {
  const sheets = google.sheets({ version: 'v4', auth });
  const tab = await resolveTabTitle(sheets, spreadsheetId);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${tab.replace(/'/g, "''")}'!A1:ZZ1`,
    valueRenderOption: 'UNFORMATTED_VALUE',
  });
  const row = res.data.values?.[0] || [];
  return row.map((h) => String(h ?? '').trim());
}

/** Read all rows from the Responses tab (including header row at index 0). */
export async function readSheet(auth, spreadsheetId) {
  const sheets = google.sheets({ version: 'v4', auth });
  const tab = await resolveTabTitle(sheets, spreadsheetId);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${tab.replace(/'/g, "''")}'!A1:ZZ10000`,
    valueRenderOption: 'UNFORMATTED_VALUE',
  });
  return res.data.values || [];
}

/** Turn a googleapis error into a message a normal person can act on. */
export function explainGoogleError(e) {
  const text = `${e?.message || ''} ${JSON.stringify(e?.response?.data || {})}`.toLowerCase();
  if (text.includes('invalid_grant')) {
    return 'Google access expired or was revoked. Please reconnect Google Drive from the dashboard.';
  }
  if (text.includes('has not been used') || text.includes('is disabled') || text.includes('accessnotconfigured')) {
    return 'Google Sheets API / Google Drive API is not enabled in your Google Cloud project.';
  }
  if (text.includes('insufficient') || text.includes('scope')) {
    return 'Google permissions are missing. Reconnect Google Drive and tick all permission boxes.';
  }
  if (text.includes('quota') || text.includes('rate limit') || text.includes('429')) {
    return 'Google rate limit reached. Please wait a minute and try again.';
  }
  return `Google API error: ${e?.message || 'unknown error'}`;
}

/** Download the spreadsheet as a real Excel (.xlsx) file through the Drive API. */
export async function exportXlsx(auth, spreadsheetId) {
  const drive = google.drive({ version: 'v3', auth });
  const res = await drive.files.export(
    {
      fileId: spreadsheetId,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
    { responseType: 'arraybuffer' }
  );
  return Buffer.from(res.data);
}

/** Find or create a folder inside the user's Google Drive. */
export async function ensureDriveFolder(auth, folderName = 'Softmax Forms Media') {
  const drive = google.drive({ version: 'v3', auth });
  const safeName = String(folderName || 'Softmax Forms Media').replace(/'/g, "\\'").slice(0, 120);
  const existing = await drive.files.list({
    q: `name = '${safeName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id, name)',
    pageSize: 1,
  });
  const hit = existing.data.files?.[0];
  if (hit?.id) return hit.id;

  const created = await drive.files.create({
    requestBody: {
      name: safeName,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id',
  });
  return created.data.id;
}

/**
 * Upload an image or file directly into the owner's Google Drive, grant
 * link-readable permission so respondents can view form images/files, and
 * return the public Drive link + direct image thumbnail URL.
 */
export async function uploadFileToDrive(
  auth,
  { name, mimeType = 'application/octet-stream', bytes, folderName = 'Softmax Forms Media' }
) {
  const drive = google.drive({ version: 'v3', auth });
  const folderId = await ensureDriveFolder(auth, folderName).catch(() => null);
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);

  const created = await drive.files.create({
    requestBody: {
      name: String(name || 'file').slice(0, 180),
      mimeType,
      ...(folderId ? { parents: [folderId] } : {}),
    },
    media: {
      mimeType,
      body: Readable.from(buf),
    },
    fields: 'id, name, mimeType, size, webViewLink',
  });

  const fileId = created.data.id;
  await drive.permissions
    .create({
      fileId,
      requestBody: { role: 'reader', type: 'anyone' },
    })
    .catch(() => {});

  const webViewLink = created.data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`;
  const imageUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1600`;

  return {
    fileId,
    name: created.data.name || name,
    mimeType: created.data.mimeType || mimeType,
    size: Number(created.data.size || buf.length),
    webViewLink,
    imageUrl,
    url: mimeType.startsWith('image/') ? imageUrl : webViewLink,
  };
}






// // Google Drive + Sheets helpers (server only).
// // Each Softmax user connects THEIR OWN Google account once (OAuth). Sheets are created
// // inside that user's Drive, so only they (and whoever they share it with) can open them.
// import { google } from 'googleapis';
// import { db } from './firebaseAdmin';

// export const GOOGLE_SCOPES = [
//   'https://www.googleapis.com/auth/spreadsheets',
//   'https://www.googleapis.com/auth/drive.file',
//   'https://www.googleapis.com/auth/userinfo.email',
// ];

// export const SHEET_TAB = 'Responses';

// export function appUrl() {
//   return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
// }

// export function newOAuthClient() {
//   return new google.auth.OAuth2(
//     process.env.GOOGLE_CLIENT_ID,
//     process.env.GOOGLE_CLIENT_SECRET,
//     `${appUrl()}/api/google/callback`
//   );
// }

// /** Returns an authorised OAuth client for a user, or null if they have not connected Google. */
// export async function getUserAuth(uid) {
//   const snap = await db().collection('private').doc(uid).get();
//   const token = snap.exists ? snap.data().googleRefreshToken : null;
//   if (!token) return null;
//   const client = newOAuthClient();
//   client.setCredentials({ refresh_token: token });
//   return client;
// }

// export async function createSheet(auth, title, headers) {
//   const sheets = google.sheets({ version: 'v4', auth });
//   const created = await sheets.spreadsheets.create({
//     requestBody: {
//       properties: { title: `${title} (Softmax Forms)`.slice(0, 200) },
//       sheets: [{ properties: { title: SHEET_TAB, gridProperties: { frozenRowCount: 1 } } }],
//     },
//     fields: 'spreadsheetId,spreadsheetUrl,sheets.properties.sheetId',
//   });
//   const spreadsheetId = created.data.spreadsheetId;
//   const tabId = created.data.sheets?.[0]?.properties?.sheetId ?? 0;

//   await sheets.spreadsheets.values.update({
//     spreadsheetId,
//     range: `${SHEET_TAB}!A1`,
//     valueInputOption: 'RAW',
//     requestBody: { values: [headers] },
//   });

//   await styleHeader(sheets, spreadsheetId, tabId).catch(() => {});
//   return { spreadsheetId, url: created.data.spreadsheetUrl };
// }

// async function styleHeader(sheets, spreadsheetId, sheetId) {
//   await sheets.spreadsheets.batchUpdate({
//     spreadsheetId,
//     requestBody: {
//       requests: [
//         {
//           repeatCell: {
//             range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
//             cell: {
//               userEnteredFormat: {
//                 textFormat: { bold: true },
//                 backgroundColor: { red: 0.93, green: 0.91, blue: 1 },
//               },
//             },
//             fields: 'userEnteredFormat(textFormat,backgroundColor)',
//           },
//         },
//       ],
//     },
//   });
// }

// /** Append ONE response row at the bottom of the sheet. */
// export async function appendRow(auth, spreadsheetId, row) {
//   const sheets = google.sheets({ version: 'v4', auth });
//   await sheets.spreadsheets.values.append({
//     spreadsheetId,
//     range: `${SHEET_TAB}!A1`,
//     valueInputOption: 'RAW', // RAW => text like "=SUM(..)" is stored as text, never as a formula
//     insertDataOption: 'INSERT_ROWS',
//     requestBody: { values: [row] },
//   });
// }

// /** Replace the whole tab with header + rows (used when questions change or a row is deleted). */
// export async function writeAll(auth, spreadsheetId, headers, rows) {
//   const sheets = google.sheets({ version: 'v4', auth });
//   await sheets.spreadsheets.values.clear({ spreadsheetId, range: SHEET_TAB });
//   await sheets.spreadsheets.values.update({
//     spreadsheetId,
//     range: `${SHEET_TAB}!A1`,
//     valueInputOption: 'RAW',
//     requestBody: { values: [headers, ...rows] },
//   });
// }

// /** Turn a googleapis error into a message a normal person can act on. */
// export function explainGoogleError(e) {
//   const text = `${e?.message || ''} ${JSON.stringify(e?.response?.data || {})}`.toLowerCase();
//   if (text.includes('invalid_grant')) {
//     return 'Google access expired or was revoked. Please reconnect Google Drive from the dashboard.';
//   }
//   if (text.includes('has not been used') || text.includes('is disabled') || text.includes('accessnotconfigured')) {
//     return 'Google Sheets API / Google Drive API is not enabled in your Google Cloud project.';
//   }
//   if (text.includes('insufficient') || text.includes('scope')) {
//     return 'Google permissions are missing. Reconnect Google Drive and tick all permission boxes.';
//   }
//   if (text.includes('quota') || text.includes('rate limit')) {
//     return 'Google rate limit reached. Please wait a minute and try again.';
//   }
//   return `Google API error: ${e?.message || 'unknown error'}`;
// }

// /** Download the spreadsheet as a real Excel (.xlsx) file through the Drive API. */
// export async function exportXlsx(auth, spreadsheetId) {
//   const drive = google.drive({ version: 'v3', auth });
//   const res = await drive.files.export(
//     {
//       fileId: spreadsheetId,
//       mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
//     },
//     { responseType: 'arraybuffer' }
//   );
//   return Buffer.from(res.data);
// }
