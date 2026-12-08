import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle, requireUser } from '@/lib/server';
import { explainGoogleError } from '@/lib/google';
import {
  getOwnedForm, listResponses, rebuildSheet,
  readSheetResponses, deleteSheetResponse, mergeResponses,
} from '@/lib/forms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

// Latest 500 responses (newest first) for the "Responses" tab.
export const GET = handle(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);

  if (form.settings?.storageMode === 'sheet' && form.sheetId) {
    const cloudFallback = await listResponses(id, { limit: 500, order: 'desc' }).catch(() => []);
    try {
      const sheetRows = await readSheetResponses(form, user.uid, { limit: 500 });
      const merged = mergeResponses(cloudFallback, sheetRows, form);
      const total = merged.length < 500 ? merged.length : Math.max(form.responseCount || 0, merged.length);
      if (merged.length < 500 && (form.responseCount || 0) !== merged.length) {
        db().collection('forms').doc(id).update({ responseCount: merged.length }).catch(() => {});
      }
      return NextResponse.json({ responses: merged, total });
    } catch (e) {
      console.warn('[read sheet]', e?.message);
      return NextResponse.json({
        responses: cloudFallback,
        total: Math.max(form.responseCount || 0, cloudFallback.length),
        sheetWarning: explainGoogleError(e),
      });
    }
  }

  const responses = await listResponses(id, { limit: 500, order: 'desc' });
  const total = responses.length < 500 ? responses.length : Math.max(form.responseCount || 0, responses.length);
  if (responses.length < 500 && !form.sheetId && (form.responseCount || 0) !== responses.length) {
    db().collection('forms').doc(id).update({ responseCount: responses.length }).catch(() => {});
  }
  return NextResponse.json({ responses, total });
});

// DELETE /api/forms/:id/responses?rid=<responseId>
export const DELETE = handle(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);
  const rid = new URL(req.url).searchParams.get('rid');
  if (!rid) throw new ApiError(400, 'Missing response id.');

  /* ------------------------------------------------------------ SHEET-ONLY MODE */
  if (form.settings?.storageMode === 'sheet') {
    let deletedFromSheet = false;
    let deletedFromCloud = false;
    try {
      if (form.sheetId) {
        deletedFromSheet = await deleteSheetResponse(form, user.uid, rid);
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      console.error('[delete sheet row]', e);
      throw new ApiError(502, explainGoogleError(e));
    }

    const fsRef = db().collection('forms').doc(id).collection('responses').doc(rid);
    const fsSnap = await fsRef.get();
    if (fsSnap.exists) {
      await fsRef.delete();
      deletedFromCloud = true;
    }

    if (!deletedFromSheet && !deletedFromCloud) {
      throw new ApiError(404, 'Response not found.');
    }
    if ((form.responseCount || 0) > 0) {
      await db().collection('forms').doc(id).update({ responseCount: FieldValue.increment(-1) });
    }
    return NextResponse.json({ ok: true });
  }

  /* ------------------------------------------------------------ FIRESTORE MODE */
  const ref = db().collection('forms').doc(id).collection('responses').doc(rid);
  const snap = await ref.get();
  if (!snap.exists) throw new ApiError(404, 'Response not found.');
  await ref.delete();
  if ((form.responseCount || 0) > 0) {
    await db().collection('forms').doc(id).update({ responseCount: FieldValue.increment(-1) });
  }

  let sheetError = null;
  if (form.sheetId) {
    try {
      await rebuildSheet(form, user.uid);
    } catch (e) {
      console.error('[rebuild sheet]', e);
      sheetError = e.status ? e.message : explainGoogleError(e);
    }
  }
  return NextResponse.json({ ok: true, sheetError });
});









// import { NextResponse } from 'next/server';
// import { FieldValue } from 'firebase-admin/firestore';
// import { db } from '@/lib/firebaseAdmin';
// import { ApiError, handle, requireUser } from '@/lib/server';
// import { explainGoogleError } from '@/lib/google';
// import { getOwnedForm, listResponses, rebuildSheet } from '@/lib/forms';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// // Latest 500 responses (newest first) for the "Responses" tab.
// export const GET = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   const form = await getOwnedForm(id, user.uid);
//   const responses = await listResponses(id, { limit: 500, order: 'desc' });
//   return NextResponse.json({ responses, total: form.responseCount || responses.length });
// });

// // DELETE /api/forms/:id/responses?rid=<responseId>
// export const DELETE = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   const form = await getOwnedForm(id, user.uid);
//   const rid = new URL(req.url).searchParams.get('rid');
//   if (!rid) throw new ApiError(400, 'Missing response id.');

//   const ref = db().collection('forms').doc(id).collection('responses').doc(rid);
//   const snap = await ref.get();
//   if (!snap.exists) throw new ApiError(404, 'Response not found.');
//   await ref.delete();
//   await db().collection('forms').doc(id).update({ responseCount: FieldValue.increment(-1) });

//   let sheetError = null;
//   if (form.sheetId) {
//     try {
//       await rebuildSheet(form, user.uid);
//     } catch (e) {
//       console.error('[rebuild sheet]', e);
//       sheetError = e.status ? e.message : explainGoogleError(e);
//     }
//   }
//   return NextResponse.json({ ok: true, sheetError });
// });
