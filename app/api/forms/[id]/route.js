import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { handle, requireUser } from '@/lib/server';
import { explainGoogleError } from '@/lib/google';
import {
  getOwnedForm, sanitizeFields, sanitizeSettings, sanitizeTheme,
  headerSignature, rebuildSheet, deleteAllResponses,
} from '@/lib/forms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = handle(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);
  return NextResponse.json({ form });
});

// Autosave from the editor. Only whitelisted, sanitised fields are written.
export const PATCH = handle(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);
  const body = await req.json().catch(() => ({}));

  const patch = { updatedAt: Date.now() };
  if ('title' in body) patch.title = String(body.title || '').trim().slice(0, 200) || 'Untitled form';
  if ('description' in body) patch.description = String(body.description || '').slice(0, 2000);
  if ('fields' in body) patch.fields = sanitizeFields(body.fields);
  if ('settings' in body) patch.settings = sanitizeSettings(body.settings);
  if ('theme' in body) patch.theme = sanitizeTheme(body.theme);

  await db().collection('forms').doc(id).update(patch);
  const updated = { ...form, ...patch };

  // If questions / columns changed, keep the Google Sheet in sync — but ONLY in firestore mode.
  let sheetError = null;
  const mode = updated.settings?.storageMode || 'firestore';
  if (mode === 'firestore' && updated.sheetId && headerSignature(form) !== headerSignature(updated)) {
    try {
      await rebuildSheet(updated, user.uid);
    } catch (e) {
      console.error('[rebuild sheet]', e);
      sheetError = e.status ? e.message : explainGoogleError(e);
    }
  }
  return NextResponse.json({ ok: true, updatedAt: patch.updatedAt, sheetError });
});

// Delete the form + its stored responses. The Google Sheet stays in the user's Drive.
export const DELETE = handle(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getOwnedForm(id, user.uid);
  const ref = db().collection('forms').doc(id);
  await deleteAllResponses(ref);
  await ref.delete();
  return NextResponse.json({ ok: true });
});





// import { NextResponse } from 'next/server';
// import { db } from '@/lib/firebaseAdmin';
// import { handle, requireUser } from '@/lib/server';
// import { explainGoogleError } from '@/lib/google';
// import {
//   getOwnedForm, sanitizeFields, sanitizeSettings, sanitizeTheme,
//   headerSignature, rebuildSheet, deleteAllResponses,
// } from '@/lib/forms';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// export const GET = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   const form = await getOwnedForm(id, user.uid);
//   return NextResponse.json({ form });
// });

// // Autosave from the editor. Only whitelisted, sanitised fields are written.
// export const PATCH = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   const form = await getOwnedForm(id, user.uid);
//   const body = await req.json().catch(() => ({}));

//   const patch = { updatedAt: Date.now() };
//   if ('title' in body) patch.title = String(body.title || '').trim().slice(0, 200) || 'Untitled form';
//   if ('description' in body) patch.description = String(body.description || '').slice(0, 2000);
//   if ('fields' in body) patch.fields = sanitizeFields(body.fields);
//   if ('settings' in body) patch.settings = sanitizeSettings(body.settings);
//   if ('theme' in body) patch.theme = sanitizeTheme(body.theme);

//   await db().collection('forms').doc(id).update(patch);
//   const updated = { ...form, ...patch };

//   // If questions / columns changed, keep the Google Sheet in sync.
//   let sheetError = null;
//   if (updated.sheetId && headerSignature(form) !== headerSignature(updated)) {
//     try {
//       await rebuildSheet(updated, user.uid);
//     } catch (e) {
//       console.error('[rebuild sheet]', e);
//       sheetError = e.status ? e.message : explainGoogleError(e);
//     }
//   }
//   return NextResponse.json({ ok: true, updatedAt: patch.updatedAt, sheetError });
// });

// // Delete the form + its stored responses. The Google Sheet stays in the user's Drive.
// export const DELETE = handle(async (req, ctx) => {
//   const user = await requireUser(req);
//   const { id } = await ctx.params;
//   await getOwnedForm(id, user.uid);
//   const ref = db().collection('forms').doc(id);
//   await deleteAllResponses(ref);
//   await ref.delete();
//   return NextResponse.json({ ok: true });
// });
