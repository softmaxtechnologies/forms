import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { handle, requireUser } from '@/lib/server';
import { getUserAuth, createSheet, explainGoogleError } from '@/lib/google';
import { sanitizeFields, sanitizeSettings, sanitizeTheme, buildHeaders } from '@/lib/forms';
import { newField } from '@/lib/shared';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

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
  const body = await req.json().catch(() => ({}));

  let fields = sanitizeFields(body.fields);
  if (!fields.length) fields = sanitizeFields([{ ...newField('short'), label: 'Your question', required: true }]);

  const now = Date.now();
  const form = {
    ownerId: user.uid,
    title: String(body.title || '').trim().slice(0, 200) || 'Untitled form',
    description: String(body.description || '').slice(0, 2000),
    fields,
    settings: sanitizeSettings(body.settings),
    theme: sanitizeTheme(body.theme),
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
