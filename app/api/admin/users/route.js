import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { PLAN_ORDER, requireAdmin } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const PATCH = handle(async (req) => {
  const admin = await requireAdmin(req);
  const body = await req.json().catch(() => ({}));
  const uid = String(body.uid || '').trim();
  if (!uid) throw new ApiError(400, 'Missing user ID.');

  const userRef = db().collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) throw new ApiError(404, 'User not found.');

  const patch = {};
  if (typeof body.isAdmin === 'boolean') {
    if (uid === admin.uid && body.isAdmin === false) {
      throw new ApiError(400, 'You cannot remove your own admin access.');
    }
    patch.isAdmin = body.isAdmin;
  }
  if (typeof body.approved === 'boolean') patch.approved = body.approved;
  if (typeof body.rejected === 'boolean') patch.rejected = body.rejected;

  if (typeof body.plan === 'string') {
    const planId = body.plan.trim().toLowerCase();
    if (!PLAN_ORDER.includes(planId)) throw new ApiError(400, 'Invalid plan.');
    patch.plan = planId;
    if (planId === 'free') {
      patch.planStartedAt = null;
      patch.planExpiresAt = null;
    } else {
      const days = Number(body.durationDays || 30);
      const now = Date.now();
      patch.planStartedAt = now;
      patch.planExpiresAt = now + Math.max(1, days) * 24 * 60 * 60 * 1000;
      patch.approved = true;
      patch.rejected = false;
    }
  }

  if (Object.keys(patch).length === 0) {
    throw new ApiError(400, 'No valid fields to update.');
  }

  await userRef.update(patch);
  return NextResponse.json({ ok: true, patch });
});
