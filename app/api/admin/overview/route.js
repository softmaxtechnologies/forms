import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { handle } from '@/lib/server';
import { getAllPlans, getAppConfig, getPaymentConfig, PLAN_FEATURE_META, requireAdmin } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = handle(async (req) => {
  await requireAdmin(req);
  const [plans, paymentConfig, appConfig, usersSnap, paymentsSnap, reportsSnap, formsSnap] = await Promise.all([
    getAllPlans(),
    getPaymentConfig(),
    getAppConfig(),
    db().collection('users').get(),
    db().collection('payment_requests').get(),
    db().collection('abuse_reports').get(),
    db().collection('forms').get(),
  ]);

  const users = usersSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.lastLoginAt || b.createdAt || 0) - (a.lastLoginAt || a.createdAt || 0));

  const userById = Object.fromEntries(users.map((u) => [u.uid || u.id, u]));

  const payments = paymentsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const reports = reportsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const forms = formsSnap.docs
    .map((d) => {
      const f = d.data() || {};
      const owner = userById[f.ownerId] || null;
      const fields = Array.isArray(f.fields) ? f.fields : [];
      return {
        id: d.id,
        ownerId: f.ownerId || '',
        ownerName: owner?.name || '',
        ownerEmail: owner?.email || '',
        ownerIsAdmin: !!(f.ownerIsAdmin || owner?.isAdmin),
        title: f.title || 'Untitled form',
        description: String(f.description || '').slice(0, 160),
        fieldCount: fields.length,
        hasPayment: fields.some((q) => q && q.type === 'payment'),
        storageMode: f.settings?.storageMode || 'firestore',
        acceptResponses: f.settings?.acceptResponses !== false,
        responseCount: typeof f.responseCount === 'number' ? f.responseCount : 0,
        createdAt: f.createdAt || 0,
        updatedAt: f.updatedAt || 0,
      };
    })
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

  return NextResponse.json({
    plans,
    featureMeta: PLAN_FEATURE_META,
    paymentConfig,
    appConfig,
    users,
    payments,
    reports,
    forms,
  });
});
