import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { requireAdmin } from '@/lib/plans';
import { deleteAllResponses } from '@/lib/forms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = handle(async (req) => {
  const { uid: adminUid } = await requireAdmin(req);
  const body = await req.json().catch(() => ({}));
  const reportId = String(body.reportId || '').trim();
  const action = String(body.action || '').trim();
  if (!reportId) throw new ApiError(400, 'Missing reportId.');
  if (!['dismiss', 'close_form', 'delete_form', 'block_owner'].includes(action)) {
    throw new ApiError(400, 'Invalid report action.');
  }

  const firestore = db();
  const reportRef = firestore.collection('abuse_reports').doc(reportId);
  const reportSnap = await reportRef.get();
  if (!reportSnap.exists) throw new ApiError(404, 'Abuse report not found.');
  const report = reportSnap.data() || {};

  const now = Date.now();
  if (action === 'dismiss') {
    await reportRef.update({ status: 'dismissed', reviewedAt: now, reviewedBy: adminUid });
    return NextResponse.json({ ok: true, status: 'dismissed' });
  }

  if (report.formId) {
    const formRef = firestore.collection('forms').doc(report.formId);
    const formSnap = await formRef.get();
    if (formSnap.exists) {
      if (action === 'delete_form') {
        await deleteAllResponses(formRef);
        await formRef.delete();
      } else if (action === 'close_form' || action === 'block_owner') {
        await formRef.update({ 'settings.acceptResponses': false, updatedAt: now });
      }
    }
  }

  if (action === 'block_owner' && report.ownerId) {
    await firestore.collection('users').doc(report.ownerId).update({
      rejected: true,
      approved: false,
      updatedAt: now,
    }).catch(() => {});
  }

  await reportRef.update({
    status: 'action_taken',
    actionTaken: action,
    reviewedAt: now,
    reviewedBy: adminUid,
  });

  return NextResponse.json({ ok: true, status: 'action_taken' });
});
