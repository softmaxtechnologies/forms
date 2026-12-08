import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { DEFAULT_PLANS, PLAN_ORDER, requireAdmin, sanitizeFeatures } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const PUT = handle(async (req) => {
  await requireAdmin(req);
  const body = await req.json().catch(() => ({}));
  const planId = String(body.id || '').trim().toLowerCase();
  if (!PLAN_ORDER.includes(planId)) {
    throw new ApiError(400, 'Invalid plan ID.');
  }

  const base = DEFAULT_PLANS[planId];
  const priceInr = Number(body.priceInr);
  const durationDays = Number(body.durationDays);

  const patch = {
    id: planId,
    name: String(body.name || base.name).trim().slice(0, 40) || base.name,
    priceInr: Number.isFinite(priceInr) && priceInr >= 0 ? Math.round(priceInr) : base.priceInr,
    durationDays: Number.isFinite(durationDays) && durationDays >= 0 ? Math.round(durationDays) : base.durationDays,
    badge: String(body.badge ?? base.badge).trim().slice(0, 30),
    description: String(body.description ?? base.description).trim().slice(0, 240),
    sortOrder: base.sortOrder,
    features: sanitizeFeatures(body.features, base.features),
    updatedAt: Date.now(),
  };

  await db().collection('plans').doc(planId).set(patch, { merge: true });
  return NextResponse.json({ ok: true, plan: patch });
});
