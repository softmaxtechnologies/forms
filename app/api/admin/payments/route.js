import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { getAllPlans, requireAdmin } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = handle(async (req) => {
  const admin = await requireAdmin(req);
  const body = await req.json().catch(() => ({}));
  const requestId = String(body.requestId || '').trim();
  const action = String(body.action || '').trim().toLowerCase();
  const adminNote = String(body.adminNote || '').trim().slice(0, 300);

  if (!requestId || !['approve', 'reject'].includes(action)) {
    throw new ApiError(400, 'Invalid payment review action.');
  }

  const payRef = db().collection('payment_requests').doc(requestId);
  const paySnap = await payRef.get();
  if (!paySnap.exists) throw new ApiError(404, 'Payment request not found.');
  const pay = paySnap.data();

  if (pay.status !== 'pending') {
    throw new ApiError(400, `Payment request was already ${pay.status}.`);
  }

  const now = Date.now();
  const nextStatus = action === 'approve' ? 'approved' : 'rejected';

  const plans = await getAllPlans();
  const targetPlan = plans.find((p) => p.id === pay.planId);
  const durationDays = Number(pay.durationDays || targetPlan?.durationDays || 30);

  const batch = db().batch();
  batch.update(payRef, {
    status: nextStatus,
    adminNote: adminNote || null,
    reviewedAt: now,
    reviewedBy: admin.uid,
  });

  if (action === 'approve' && pay.uid) {
    const userRef = db().collection('users').doc(pay.uid);
    batch.set(
      userRef,
      {
        plan: pay.planId,
        approved: true,
        rejected: false,
        planStartedAt: now,
        planExpiresAt: now + durationDays * 24 * 60 * 60 * 1000,
      },
      { merge: true }
    );
  }

  await batch.commit();
  return NextResponse.json({ ok: true, status: nextStatus });
});
