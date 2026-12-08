import { ApiError, handle, requireUser } from '@/lib/server';
import { getUserAuth, exportXlsx } from '@/lib/google';
import { getOwnedForm, listResponses, buildHeaders, buildRow, toCsv, readSheetResponses, mergeResponses } from '@/lib/forms';
import { requireUserCapability } from '@/lib/plans';
import { buildAnalyticsCsv, buildPdfReportBytes, buildSingleResponsePdfBytes, buildWordDocString } from '@/lib/exportReport';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function loadExportResponses(form, uid) {
  if (form.settings?.storageMode === 'sheet' && form.sheetId) {
    const cloud = await listResponses(form.id, { limit: 10000, order: 'desc' }).catch(() => []);
    try {
      const sheetRows = await readSheetResponses(form, uid, { limit: 10000 });
      return mergeResponses(cloud, sheetRows, form);
    } catch (_) {
      return cloud;
    }
  }
  return listResponses(form.id, { limit: 10000, order: 'desc' });
}

// GET /api/forms/:id/export?format=xlsx|csv|pdf|doc&scope=both|charts|data
export const GET = handle(async (req, ctx) => {
  const user = await requireUser(req);
  await requireUserCapability(
    user.uid,
    'canExportExcelCsv',
    'Upgrade your plan to export Excel / CSV / PDF / Word files.'
  );
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);

  const sp = new URL(req.url).searchParams;
  const rid = (sp.get('rid') || '').trim();
  const format = (sp.get('format') || 'csv').toLowerCase();
  const rawScope = (sp.get('scope') || 'both').toLowerCase();
  const scope = rawScope === 'charts' ? 'charts' : (rawScope === 'data' ? 'data' : 'both');
  if (scope === 'charts' && !rid) {
    await requireUserCapability(
      user.uid,
      'canViewResponses',
      'Upgrade your plan to export charts and analytics.'
    );
  }
  const chartsOnly = scope === 'charts';
  const name = (form.title || 'form').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'form';
  const suffix = scope === 'charts' ? '_charts' : (scope === 'data' ? '_data' : '');

  if (format === 'pdf') {
    const responses = await loadExportResponses(form, user.uid);
    if (rid) {
      const idx = responses.findIndex((r) => r.id === rid);
      if (idx < 0) throw new ApiError(404, 'Response not found.');
      const displayNum = responses.length - idx;
      const pdfBytes = buildSingleResponsePdfBytes(form, responses[idx], displayNum);
      return new Response(pdfBytes, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${name}_response_${displayNum}.pdf"`,
          'Cache-Control': 'no-store',
        },
      });
    }
    const pdfBytes = buildPdfReportBytes(form, responses, { scope });
    return new Response(pdfBytes, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${name}${suffix}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (format === 'doc' || format === 'docx') {
    const responses = await loadExportResponses(form, user.uid);
    const html = buildWordDocString(form, responses, { scope });
    return new Response(html, {
      headers: {
        'Content-Type': 'application/msword; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}${suffix}.doc"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (format === 'xlsx' && form.sheetId && !chartsOnly) {
    const auth = await getUserAuth(user.uid);
    if (auth) {
      try {
        const buffer = await exportXlsx(auth, form.sheetId);
        return new Response(buffer, {
          headers: {
            'Content-Type': XLSX,
            'Content-Disposition': `attachment; filename="${name}${suffix}.xlsx"`,
            'Cache-Control': 'no-store',
          },
        });
      } catch (e) {
        console.warn('[export xlsx fallback to csv]', e?.message);
      }
    }
  }

  if (chartsOnly) {
    const responses = await loadExportResponses(form, user.uid);
    const csv = buildAnalyticsCsv(form, responses);
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${name}_charts.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  // Direct CSV / Excel-compatible export (works even without Google Drive)
  const responses = await loadExportResponses(form, user.uid);
  let csv = toCsv(buildHeaders(form), responses.map((r) => buildRow(form, r)));
  if (scope === 'both') {
    const analyticsCsv = buildAnalyticsCsv(form, responses).replace(/^\uFEFF/, '');
    csv = `${csv}\r\n\r\nAnalytics Summary\r\n${analyticsCsv}`;
  }

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${name}${suffix}.csv"`,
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
