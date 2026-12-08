import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { handle, requireUser } from '@/lib/server';
import { getAllPlans, getAppConfig, getEffectivePlanForUser, getPaymentConfig } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function loadProfile(decoded) {
  const uid = decoded.uid;
  const ref = db().collection('users').doc(uid);
  const snap = await ref.get();
  const now = Date.now();
  const fallbackName =
    decoded.name || (decoded.email || '').split('@')[0] || 'User';

  let data;
  if (!snap.exists) {
    const appCfg = await getAppConfig();
    data = {
      uid,
      name: String(fallbackName).slice(0, 80),
      email: decoded.email || null,
      photoURL: decoded.picture || null,
      provider: decoded.firebase?.sign_in_provider || 'google.com',
      plan: 'free',
      planStartedAt: null,
      planExpiresAt: null,
      isAdmin: false,
      approved: appCfg.autoApproveNewUsers !== false,
      rejected: false,
      createdAt: now,
      lastLoginAt: now,
    };
    await ref.set(data);
  } else {
    data = snap.data();
    const patch = { lastLoginAt: now };
    if (!data.photoURL && decoded.picture) patch.photoURL = decoded.picture;
    if (typeof data.isAdmin !== 'boolean') patch.isAdmin = false;
    if (typeof data.plan !== 'string' || !data.plan) patch.plan = 'free';
    if (typeof data.approved !== 'boolean') patch.approved = true;
    if (typeof data.rejected !== 'boolean') patch.rejected = false;
    // Auto-expire paid plan if past expiry
    if (
      data.plan !== 'free' &&
      !data.isAdmin &&
      typeof data.planExpiresAt === 'number' &&
      data.planExpiresAt <= now
    ) {
      patch.plan = 'free';
    }
    await ref.update(patch);
    data = { ...data, ...patch };
  }

  const [priv, plans, effective, paymentConfig] = await Promise.all([
    db().collection('private').doc(uid).get(),
    getAllPlans(),
    getEffectivePlanForUser(data),
    getPaymentConfig(),
  ]);
  const p = priv.exists ? priv.data() : {};

  return {
    profile: {
      ...data,
      plan: effective.planId,
      isAdmin: !!data.isAdmin,
      googleConnected: !!p.googleRefreshToken,
      googleEmail: p.googleEmail || null,
    },
    activePlan: effective.plan,
    plans,
    paymentConfig,
  };
}

export const POST = handle(async (req) => {
  const decoded = await requireUser(req);
  const res = await loadProfile(decoded);
  return NextResponse.json(res);
});

export const GET = handle(async (req) => {
  const decoded = await requireUser(req);
  const res = await loadProfile(decoded);
  return NextResponse.json(res);
});
