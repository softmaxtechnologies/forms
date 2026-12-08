import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle, requireUser } from '@/lib/server';
import { buildUpiUri, getAllPlans, getPaymentConfig } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = handle(async (req) => {
  const user = await requireUser(req);
  const snap = await db()
    .collection('payment_requests')
    .where('uid', '==', user.uid)
    .get();
  const requests = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return NextResponse.json({ requests });
});

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const body = await req.json().catch(() => ({}));
  const planId = String(body.planId || '').trim().toLowerCase();
  const transactionId = String(body.transactionId || '').trim();
  const note = String(body.note || '').trim().slice(0, 300);

  if (!['silver', 'gold', 'platinum'].includes(planId)) {
    throw new ApiError(400, 'Please select a valid paid plan (Silver, Gold, or Platinum).');
  }
  if (transactionId.length < 6 || transactionId.length > 100) {
    throw new ApiError(400, 'Please enter a valid Transaction ID / UTR (6–100 characters).');
  }

  const [plans, payCfg, userSnap] = await Promise.all([
    getAllPlans(),
    getPaymentConfig(),
    db().collection('users').doc(user.uid).get(),
  ]);
  const plan = plans.find((p) => p.id === planId);
  if (!plan) throw new ApiError(404, 'Plan not found.');

  const userData = userSnap.exists ? userSnap.data() : {};
  const upiUri = buildUpiUri({
    upiId: payCfg.upiId,
    payeeName: payCfg.payeeName,
    amountInr: plan.priceInr,
    note: `${payCfg.notePrefix || 'Softmax'}-${plan.name}-${user.uid.slice(0, 6)}`,
  });

  const now = Date.now();
  const doc = {
    uid: user.uid,
    userEmail: userData.email || user.email || null,
    userName: userData.name || user.name || 'User',
    planId: plan.id,
    planName: plan.name,
    amountInr: plan.priceInr,
    durationDays: plan.durationDays || 30,
    transactionId,
    note,
    upiUri,
    status: 'pending',
    adminNote: null,
    createdAt: now,
    reviewedAt: null,
    reviewedBy: null,
  };

  const ref = await db().collection('payment_requests').add(doc);
  return NextResponse.json({ request: { id: ref.id, ...doc } });
});
