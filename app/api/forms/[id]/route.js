import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { handle, requireUser } from '@/lib/server';
import { explainGoogleError } from '@/lib/google';
import {
  getOwnedForm, sanitizeFields, sanitizeSettings, sanitizeTheme,
  headerSignature, rebuildSheet, syncSheetHeaders, migrateSheetResponsesToFirestore, deleteAllResponses,
} from '@/lib/forms';
import { requireUserCapability } from '@/lib/plans';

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
  const { isAdmin } = await requireUserCapability(user.uid, 'canEditForms');
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);
  const body = await req.json().catch(() => ({}));

  const patch = { updatedAt: Date.now(), ownerIsAdmin: !!isAdmin };
  if ('title' in body) patch.title = String(body.title || '').trim().slice(0, 200) || 'Untitled form';
  if ('description' in body) patch.description = String(body.description || '').slice(0, 2000);
  if ('headerImageUrl' in body) {
    patch.headerImageUrl =
      typeof body.headerImageUrl === 'string' && /^https?:\/\//i.test(body.headerImageUrl.trim())
        ? body.headerImageUrl.trim().slice(0, 1000)
        : null;
  }
  if ('headerImageDriveId' in body) {
    patch.headerImageDriveId =
      typeof body.headerImageDriveId === 'string' && body.headerImageDriveId.trim()
        ? body.headerImageDriveId.trim().slice(0, 200)
        : null;
  }
  if ('fields' in body) {
    const cleanFields = sanitizeFields(body.fields);
    const prevFields = Array.isArray(form.fields) ? form.fields : [];
    const hadLoc = prevFields.some((f) => f.type === 'location');
    if (!hadLoc && cleanFields.some((f) => f.type === 'location')) {
      await requireUserCapability(
        user.uid,
        'canUseLocationField',
        'Map / GPS Location questions require a plan upgrade.'
      );
    }
    const hadPay = prevFields.some((f) => f.type === 'payment');
    if (!hadPay && cleanFields.some((f) => f.type === 'payment')) {
      await requireUserCapability(
        user.uid,
        'canUsePaymentField',
        'Collect UPI Payment questions require a plan upgrade.'
      );
    }
    const hadFile = prevFields.some((f) => f.type === 'file');
    if (!hadFile && cleanFields.some((f) => f.type === 'file')) {
      await requireUserCapability(
        user.uid,
        'canUseFileUpload',
        'File upload questions require a plan upgrade.'
      );
    }
    patch.fields = cleanFields;
  }
  if ('settings' in body) {
    const cleanSettings = sanitizeSettings(body.settings);
    if (cleanSettings.storageMode === 'firestore') {
      await requireUserCapability(
        user.uid,
        'canUseCloudStorage',
        'Cloud Storage save requires a plan that includes Cloud Storage. Use Local Storage or upgrade your plan.'
      );
    } else if (cleanSettings.storageMode === 'sheet') {
      await requireUserCapability(
        user.uid,
        'canUseLocalStorageSync',
        'Local Storage sync requires an active plan with Local Storage Sync.'
      );
    }
    if (cleanSettings.acceptResponses) {
      await requireUserCapability(
        user.uid,
        'canCollectResponses',
        'Upgrade your plan to accept new responses on this form.'
      );
    }
    patch.settings = cleanSettings;
  }
  if ('theme' in body) {
    const cleanTheme = sanitizeTheme(body.theme);
    const prevColor = String(form.theme?.color || '#6c4cf5').toLowerCase();
    const prevStyle = String(form.theme?.style || 'classic');
    if (cleanTheme.color.toLowerCase() !== prevColor || cleanTheme.style !== prevStyle) {
      await requireUserCapability(
        user.uid,
        'canUseCustomThemes',
        'Custom themes & colors require a plan upgrade.'
      );
    }
    patch.theme = cleanTheme;
  }

  await db().collection('forms').doc(id).update(patch);
  const updated = { ...form, ...patch };

  // Keep the Google Sheet columns aligned whenever questions, sign-in, or storageMode change.
  let sheetError = null;
  const prevMode = form.settings?.storageMode || 'firestore';
  const mode = updated.settings?.storageMode || 'firestore';
  if (updated.sheetId && headerSignature(form) !== headerSignature(updated)) {
    try {
      if (mode === 'firestore') {
        if (prevMode === 'sheet') {
          await migrateSheetResponsesToFirestore(form, user.uid);
        }
        await rebuildSheet(updated, user.uid);
      } else {
        await syncSheetHeaders(form, updated, user.uid);
      }
    } catch (e) {
      console.error('[sync sheet]', e);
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
