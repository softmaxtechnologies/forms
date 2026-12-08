import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle, requireUser } from '@/lib/server';
import { getUserAuth, createSheet, explainGoogleError } from '@/lib/google';
import { sanitizeFields, sanitizeSettings, sanitizeTheme, buildHeaders } from '@/lib/forms';
import { newField } from '@/lib/shared';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

// List the signed-in user's forms.
export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const snap = await db().collection('forms').where('ownerId', '==', user.uid).get();
  const forms = snap.docs
    .map((d) => {
      const f = d.data();
      return {
        id: d.id,
        title: f.title,
        description: f.description || '',
        responseCount: f.responseCount || 0,
        acceptResponses: f.settings?.acceptResponses !== false,
        requireSignin: !!f.settings?.requireSignin,
        sheetUrl: f.sheetUrl || null,
        createdAt: f.createdAt,
        updatedAt: f.updatedAt,
      };
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return NextResponse.json({ forms });
});

// Create a form (and its Google Sheet, if the user connected Google Drive).
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const { plan, isAdmin } = await requireUserCapability(
    user.uid,
    'canCreateForms',
    'Free plan cannot create forms. Please upgrade to Silver, Gold, or Platinum.'
  );
  const body = await req.json().catch(() => ({}));

  if (!isAdmin && typeof plan?.features?.maxForms === 'number' && plan.features.maxForms >= 0) {
    const existingSnap = await db().collection('forms').where('ownerId', '==', user.uid).get();
    if (existingSnap.size >= plan.features.maxForms) {
      throw new ApiError(
        403,
        `Your ${plan.name} plan allows up to ${plan.features.maxForms} forms. Upgrade your plan for more.`
      );
    }
  }

  let fields = sanitizeFields(body.fields);
  if (!fields.length) fields = sanitizeFields([{ ...newField('short'), label: 'Your question', required: true }]);

  const cleanSettings = sanitizeSettings(body.settings);
  if (cleanSettings.storageMode === 'firestore') {
    await requireUserCapability(
      user.uid,
      'canUseCloudStorage',
      'Cloud Storage save requires a plan that includes Cloud Storage. Use Local Storage or upgrade your plan.'
    );
  } else {
    await requireUserCapability(
      user.uid,
      'canUseLocalStorageSync',
      'Local Storage sync requires an active plan with Local Storage Sync.'
    );
  }
  if (fields.some((f) => f.type === 'location')) {
    await requireUserCapability(
      user.uid,
      'canUseLocationField',
      'Map / GPS Location questions require a plan upgrade.'
    );
  }
  if (fields.some((f) => f.type === 'payment')) {
    await requireUserCapability(
      user.uid,
      'canUsePaymentField',
      'Collect UPI Payment questions require a plan upgrade.'
    );
  }
  if (fields.some((f) => f.type === 'file')) {
    await requireUserCapability(
      user.uid,
      'canUseFileUpload',
      'File upload questions require a plan upgrade.'
    );
  }
  const cleanTheme = sanitizeTheme(body.theme);
  if (cleanTheme.style !== 'classic' || cleanTheme.color.toLowerCase() !== '#6c4cf5') {
    await requireUserCapability(
      user.uid,
      'canUseCustomThemes',
      'Custom themes & colors require a plan upgrade.'
    );
  }

  const now = Date.now();
  const headerImageUrl =
    typeof body.headerImageUrl === 'string' && /^https?:\/\//i.test(body.headerImageUrl.trim())
      ? body.headerImageUrl.trim().slice(0, 1000)
      : null;
  const headerImageDriveId =
    typeof body.headerImageDriveId === 'string' && body.headerImageDriveId.trim()
      ? body.headerImageDriveId.trim().slice(0, 200)
      : null;

  const form = {
    ownerId: user.uid,
    ownerIsAdmin: !!isAdmin,
    title: String(body.title || '').trim().slice(0, 200) || 'Untitled form',
    description: String(body.description || '').slice(0, 2000),
    ...(headerImageUrl ? { headerImageUrl } : {}),
    ...(headerImageDriveId ? { headerImageDriveId } : {}),
    fields,
    settings: cleanSettings,
    theme: cleanTheme,
    responseCount: 0,
    sheetId: null,
    sheetUrl: null,
    createdAt: now,
    updatedAt: now,
  };

  const ref = db().collection('forms').doc();
  await ref.set(form);

  let sheetError = null;
  try {
    const auth = await getUserAuth(user.uid);
    if (auth) {
      const sheet = await createSheet(auth, form.title, buildHeaders(form));
      form.sheetId = sheet.spreadsheetId;
      form.sheetUrl = sheet.url;
      await ref.update({ sheetId: form.sheetId, sheetUrl: form.sheetUrl });
    }
  } catch (e) {
    console.error('[create sheet]', e);
    sheetError = explainGoogleError(e);
  }

  return NextResponse.json({ form: { id: ref.id, ...form }, sheetError });
});
