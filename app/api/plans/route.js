import { NextResponse } from 'next/server';
import { handle } from '@/lib/server';
import { getAllPlans, getPaymentConfig, PLAN_FEATURE_META } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = handle(async () => {
  const [plans, paymentConfig] = await Promise.all([getAllPlans(), getPaymentConfig()]);
  return NextResponse.json({
    plans,
    paymentConfig,
    featureMeta: PLAN_FEATURE_META,
  });
});
