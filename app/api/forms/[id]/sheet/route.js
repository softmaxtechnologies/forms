import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle, requireUser } from '@/lib/server';
import { getUserAuth, createSheet, explainGoogleError } from '@/lib/google';
import { getOwnedForm, buildHeaders, listResponses, rebuildSheet } from '@/lib/forms';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = handle(async (req, ctx) => {
  const user = await requireUser(req);
  await requireUserCapability(
    user.uid,
    'canUseLocalStorageSync',
    'Upgrade your plan to enable Local Storage / Spreadsheet sync.'
  );
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const form = await getOwnedForm(id, user.uid);

  const auth = await getUserAuth(user.uid);
  if (!auth) throw new ApiError(400, 'Connect your Google Drive first.');

  try {
    if (form.sheetId) {
      if (body.resync) {
        if (form.settings?.storageMode === 'sheet') {
          throw new ApiError(400, 'Re-sync is not available in Google Sheet-only mode.');
        }
        await rebuildSheet(form, user.uid);
      }
      return NextResponse.json({ sheetId: form.sheetId, sheetUrl: form.sheetUrl });
    }

    const sheet = await createSheet(auth, form.title, buildHeaders(form));
    await db().collection('forms').doc(id).update({
      sheetId: sheet.spreadsheetId,
      sheetUrl: sheet.url,
    });

    if (form.settings?.storageMode !== 'sheet') {
      const existing = await listResponses(id, { limit: 1 });
      if (existing.length) {
        await rebuildSheet({ ...form, sheetId: sheet.spreadsheetId }, user.uid);
      }
    }
    return NextResponse.json({ sheetId: sheet.spreadsheetId, sheetUrl: sheet.url });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error('[sheet]', e);
    throw new ApiError(502, explainGoogleError(e));
  }
});










// import { NextResponse } from 'next/server';
// import { db } from '@/lib/firebaseAdmin';
// import { ApiError, handle, requireUser } from '@/lib/server';
// import { getUserAuth, createSheet, explainGoogleError } from '@/lib/google';
// import { getOwnedForm, buildHeaders, listResponses, rebuildSheet } from '@/lib/forms';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// // Create the Google Sheet for a form (backfilling old responses),
// // or - with { resync: true } - rewrite the existing sheet from stored responses.
// export const POST = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   const body = await req.json().catch(() => ({}));
//   const form = await getOwnedForm(id, user.uid);

//   const auth = await getUserAuth(user.uid);
//   if (!auth) throw new ApiError(400, 'Connect your Google Drive first.');

//   try {
//     if (form.sheetId) {
//       if (body.resync) await rebuildSheet(form, user.uid);
//       return NextResponse.json({ sheetId: form.sheetId, sheetUrl: form.sheetUrl });
//     }

//     const sheet = await createSheet(auth, form.title, buildHeaders(form));
//     await db().collection('forms').doc(id).update({
//       sheetId: sheet.spreadsheetId,
//       sheetUrl: sheet.url,
//     });

//     const existing = await listResponses(id, { limit: 1 });
//     if (existing.length) {
//       await rebuildSheet({ ...form, sheetId: sheet.spreadsheetId }, user.uid);
//     }
//     return NextResponse.json({ sheetId: sheet.spreadsheetId, sheetUrl: sheet.url });
//   } catch (e) {
//     if (e instanceof ApiError) throw e;
//     console.error('[sheet]', e);
//     throw new ApiError(502, explainGoogleError(e));
//   }
// });
