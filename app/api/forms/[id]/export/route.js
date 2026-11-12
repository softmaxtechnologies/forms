import { ApiError, handle, requireUser } from '@/lib/server';
import { getUserAuth, exportXlsx, explainGoogleError, readSheet, SHEET_TAB } from '@/lib/google';
import { getOwnedForm, listResponses, buildHeaders, buildRow, toCsv, readSheetResponses } from '@/lib/forms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// GET /api/forms/:id/export?format=xlsx|csv
export const GET = handle(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);
  const isSheetOnly = form.settings?.storageMode === 'sheet';

  const format = new URL(req.url).searchParams.get('format') || (form.sheetId ? 'xlsx' : 'csv');
  const name = (form.title || 'form').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'form';

  if (format === 'xlsx') {
    if (!form.sheetId) throw new ApiError(400, 'No Google Sheet is linked to this form yet.');
    const auth = await getUserAuth(user.uid);
    if (!auth) throw new ApiError(400, 'Google Drive is not connected.');
    try {
      const buffer = await exportXlsx(auth, form.sheetId);
      return new Response(buffer, {
        headers: {
          'Content-Type': XLSX,
          'Content-Disposition': `attachment; filename="${name}.xlsx"`,
          'Cache-Control': 'no-store',
        },
      });
    } catch (e) {
      console.error('[export xlsx]', e);
      throw new ApiError(502, explainGoogleError(e));
    }
  }

  // CSV export
  let csv;
  if (isSheetOnly && form.sheetId) {
    const auth = await getUserAuth(user.uid);
    if (!auth) throw new ApiError(400, 'Google Drive is not connected.');
    const rows = await readSheet(auth, form.sheetId);
    const esc = (v) => {
      let s = String(v ?? '');
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    csv = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
  } else {
    const responses = await listResponses(id);
    csv = toCsv(buildHeaders(form), responses.map((r) => buildRow(form, r)));
  }

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});








// import { ApiError, handle, requireUser } from '@/lib/server';
// import { getUserAuth, exportXlsx, explainGoogleError } from '@/lib/google';
// import { getOwnedForm, listResponses, buildHeaders, buildRow, toCsv } from '@/lib/forms';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// // GET /api/forms/:id/export?format=xlsx|csv
// //  xlsx -> real Excel file exported from the user's Google Sheet (Drive API)
// //  csv  -> generated from the responses stored in Firestore (works without Google)
// export const GET = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   const form = await getOwnedForm(id, user.uid);

//   const format = new URL(req.url).searchParams.get('format') || (form.sheetId ? 'xlsx' : 'csv');
//   const name = (form.title || 'form').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'form';

//   if (format === 'xlsx') {
//     if (!form.sheetId) throw new ApiError(400, 'No Google Sheet is linked to this form yet.');
//     const auth = await getUserAuth(user.uid);
//     if (!auth) throw new ApiError(400, 'Google Drive is not connected.');
//     try {
//       const buffer = await exportXlsx(auth, form.sheetId);
//       return new Response(buffer, {
//         headers: {
//           'Content-Type': XLSX,
//           'Content-Disposition': `attachment; filename="${name}.xlsx"`,
//           'Cache-Control': 'no-store',
//         },
//       });
//     } catch (e) {
//       console.error('[export xlsx]', e);
//       throw new ApiError(502, explainGoogleError(e));
//     }
//   }

//   const responses = await listResponses(id);
//   const csv = toCsv(buildHeaders(form), responses.map((r) => buildRow(form, r)));
//   return new Response(csv, {
//     headers: {
//       'Content-Type': 'text/csv; charset=utf-8',
//       'Content-Disposition': `attachment; filename="${name}.csv"`,
//       'Cache-Control': 'no-store',
//     },
//   });
// });
