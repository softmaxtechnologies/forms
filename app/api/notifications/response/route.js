import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { sendNewResponsePush } from '@/lib/fcm';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Dispatches an FCM push notification to the form owner after a verified
// direct-to-Firestore mobile response submission.
export const POST = handle(async (req) => {
  const body = await req.json().catch(() => ({}));
  const formId = String(body.formId || '').trim();
  const responseId = String(body.responseId || '').trim();
  if (!formId || !responseId) {
    throw new ApiError(400, 'Missing formId or responseId.');
  }

  const formRef = db().collection('forms').doc(formId);
  const formSnap = await formRef.get();
  if (!formSnap.exists) throw new ApiError(404, 'Form not found.');
  const form = formSnap.data() || {};

  // Verify response exists in Firestore (unless direct-to-sheet mode with recent responseCount update)
  const respSnap = await formRef.collection('responses').doc(responseId).get();
  if (!respSnap.exists && form.settings?.storageMode !== 'sheet') {
    throw new ApiError(404, 'Response not found.');
  }

  const res = await sendNewResponsePush({
    ownerId: form.ownerId,
    formId,
    formTitle: form.title,
    responseId,
    totalCount: form.responseCount || 1,
  });

  return NextResponse.json({ ok: true, sent: res.sent });
});
