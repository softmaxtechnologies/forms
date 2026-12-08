import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { requireAdmin } from '@/lib/plans';
import { deleteAllResponses } from '@/lib/forms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = handle(async (req) => {
  await requireAdmin(req);
  const body = await req.json().catch(() => ({}));
  const formId = String(body.formId || '').trim();
  const action = String(body.action || '').trim();
  if (!formId) throw new ApiError(400, 'Missing formId.');
  if (!['close', 'reopen', 'delete'].includes(action)) {
    throw new ApiError(400, 'Invalid form action.');
  }

  const formRef = db().collection('forms').doc(formId);
  const snap = await formRef.get();
  if (!snap.exists) throw new ApiError(404, 'Form not found.');

  if (action === 'delete') {
    await deleteAllResponses(formRef);
    await formRef.delete();
    return NextResponse.json({ ok: true, deleted: true });
  }

  const acceptResponses = action === 'reopen';
  await formRef.update({
    'settings.acceptResponses': acceptResponses,
    updatedAt: Date.now(),
  });
  return NextResponse.json({ ok: true, acceptResponses });
});
