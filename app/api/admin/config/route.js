import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { DEFAULT_APP_CONFIG, DEFAULT_PAYMENT_CONFIG, getAppConfig, getPaymentConfig, requireAdmin } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const PUT = handle(async (req) => {
  await requireAdmin(req);
  const body = await req.json().catch(() => ({}));
  let paymentConfig = null;
  let appConfig = null;

  if ('upiId' in body || 'payeeName' in body || 'notePrefix' in body || 'instructions' in body) {
    const existingPay = await getPaymentConfig();
    const upiId = String(body.upiId ?? existingPay.upiId ?? '').trim();
    const payeeName = String(body.payeeName ?? existingPay.payeeName ?? DEFAULT_PAYMENT_CONFIG.payeeName).trim();
    const notePrefix = String(body.notePrefix ?? existingPay.notePrefix ?? DEFAULT_PAYMENT_CONFIG.notePrefix).trim();
    const instructions = String(body.instructions ?? existingPay.instructions ?? DEFAULT_PAYMENT_CONFIG.instructions).trim();

    if (!upiId || !upiId.includes('@')) {
      throw new ApiError(400, 'Please enter a valid UPI ID (e.g. name@upi).');
    }

    paymentConfig = {
      upiId: upiId.slice(0, 100),
      payeeName: payeeName.slice(0, 80) || 'Softmax Forms',
      notePrefix: notePrefix.slice(0, 30) || 'SoftmaxPlan',
      instructions: instructions.slice(0, 400),
      updatedAt: Date.now(),
    };
    await db().collection('config').doc('payment').set(paymentConfig, { merge: true });
  }

  if (typeof body.autoApproveNewUsers === 'boolean') {
    appConfig = {
      ...DEFAULT_APP_CONFIG,
      autoApproveNewUsers: body.autoApproveNewUsers,
      updatedAt: Date.now(),
    };
    await db().collection('config').doc('app').set(appConfig, { merge: true });
  } else {
    appConfig = await getAppConfig();
  }

  return NextResponse.json({
    ok: true,
    paymentConfig: paymentConfig || (await getPaymentConfig()),
    appConfig,
  });
});
