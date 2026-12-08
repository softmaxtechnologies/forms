// Plans, facilities, UPI QR helpers, and server-side plan enforcement.
import { db } from './firebaseAdmin';
import { ApiError, requireUser } from './server';

export const PLAN_ORDER = ['free', 'silver', 'gold', 'platinum'];

export const PLAN_FEATURE_META = [
  { key: 'canCreateForms', type: 'bool', label: 'Create new forms' },
  { key: 'canEditForms', type: 'bool', label: 'Edit & save forms' },
  { key: 'canCollectResponses', type: 'bool', label: 'Accept form submissions' },
  { key: 'canViewResponses', type: 'bool', label: 'View responses & charts' },
  { key: 'canUseLocalStorageSync', type: 'bool', label: 'Local Storage & Drive sync' },
  { key: 'canUseCloudStorage', type: 'bool', label: 'Cloud Storage save & sync' },
  { key: 'canUseAi', type: 'bool', label: 'AI form maker & assistant' },
  { key: 'canExportExcelCsv', type: 'bool', label: 'Download Excel / Table / PDF files' },
  { key: 'canUseCustomThemes', type: 'bool', label: 'Custom themes & styles' },
  { key: 'canEmbedWebsite', type: 'bool', label: 'Website embed code' },
  { key: 'canUseLocationField', type: 'bool', label: 'Map / GPS location question' },
  { key: 'canUsePaymentField', type: 'bool', label: 'Collect UPI payment question' },
  { key: 'canUseFileUpload', type: 'bool', label: 'File upload question' },
  { key: 'maxForms', type: 'int', label: 'Max forms (-1 = unlimited)' },
  { key: 'maxResponsesPerForm', type: 'int', label: 'Max responses per form (-1 = unlimited)' },
];

export const DEFAULT_PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    priceInr: 0,
    durationDays: 0,
    badge: 'Locked',
    description: 'Default plan. Upgrade to Silver, Gold, or Platinum to unlock form creation and collection.',
    sortOrder: 0,
    features: {
      canCreateForms: false,
      canEditForms: false,
      canCollectResponses: false,
      canViewResponses: false,
      canUseLocalStorageSync: false,
      canUseCloudStorage: false,
      canUseAi: false,
      canExportExcelCsv: false,
      canUseCustomThemes: false,
      canEmbedWebsite: false,
      canUseLocationField: false,
      canUsePaymentField: false,
      canUseFileUpload: false,
      maxForms: 0,
      maxResponsesPerForm: 0,
    },
  },
  silver: {
    id: 'silver',
    name: 'Silver',
    priceInr: 300,
    durationDays: 30,
    badge: 'Starter',
    description: 'Create up to 5 forms with Local Storage & Drive sync.',
    sortOrder: 1,
    features: {
      canCreateForms: true,
      canEditForms: true,
      canCollectResponses: true,
      canViewResponses: true,
      canUseLocalStorageSync: true,
      canUseCloudStorage: false,
      canUseAi: false,
      canExportExcelCsv: false,
      canUseCustomThemes: false,
      canEmbedWebsite: false,
      canUseLocationField: false,
      canUsePaymentField: false,
      canUseFileUpload: true,
      maxForms: 5,
      maxResponsesPerForm: 200,
    },
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    priceInr: 500,
    durationDays: 30,
    badge: 'Popular',
    description: '25 forms, AI form builder, Excel/Table downloads, themes & map questions.',
    sortOrder: 2,
    features: {
      canCreateForms: true,
      canEditForms: true,
      canCollectResponses: true,
      canViewResponses: true,
      canUseLocalStorageSync: true,
      canUseCloudStorage: true,
      canUseAi: true,
      canExportExcelCsv: true,
      canUseCustomThemes: true,
      canEmbedWebsite: true,
      canUseLocationField: true,
      canUsePaymentField: true,
      canUseFileUpload: true,
      maxForms: 25,
      maxResponsesPerForm: 2000,
    },
  },
  platinum: {
    id: 'platinum',
    name: 'Platinum',
    priceInr: 1200,
    durationDays: 30,
    badge: 'Unlimited',
    description: 'Unlimited forms, unlimited responses, AI & every pro feature.',
    sortOrder: 3,
    features: {
      canCreateForms: true,
      canEditForms: true,
      canCollectResponses: true,
      canViewResponses: true,
      canUseLocalStorageSync: true,
      canUseCloudStorage: true,
      canUseAi: true,
      canExportExcelCsv: true,
      canUseCustomThemes: true,
      canEmbedWebsite: true,
      canUseLocationField: true,
      canUsePaymentField: true,
      canUseFileUpload: true,
      maxForms: -1,
      maxResponsesPerForm: -1,
    },
  },
};

export const DEFAULT_PAYMENT_CONFIG = {
  upiId: 'softmaxforms@upi',
  payeeName: 'Softmax Forms',
  notePrefix: 'SoftmaxPlan',
  instructions:
    'Scan the QR code with any UPI app (GPay, PhonePe, Paytm), pay the exact plan amount, then enter your Transaction ID / UTR below for Admin approval.',
  updatedAt: 0,
};

export const DEFAULT_APP_CONFIG = {
  autoApproveNewUsers: true,
  updatedAt: 0,
};

export function sanitizeFeatures(input, fallbackFeatures = DEFAULT_PLANS.free.features) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const meta of PLAN_FEATURE_META) {
    if (meta.type === 'bool') {
      out[meta.key] = src[meta.key] === undefined ? !!fallbackFeatures[meta.key] : !!src[meta.key];
    } else {
      const n = Number(src[meta.key]);
      out[meta.key] = Number.isFinite(n) ? Math.trunc(n) : fallbackFeatures[meta.key];
    }
  }
  return out;
}

export function buildUpiUri({ upiId, payeeName, amountInr, note }) {
  const pa = String(upiId || DEFAULT_PAYMENT_CONFIG.upiId).trim();
  const pn = String(payeeName || DEFAULT_PAYMENT_CONFIG.payeeName).trim();
  const am = Number(amountInr || 0).toFixed(2);
  const tn = String(note || 'Softmax Plan').trim().slice(0, 60);
  const params = new URLSearchParams({
    pa,
    pn,
    am,
    cu: 'INR',
    tn,
  });
  return `upi://pay?${params.toString()}`;
}

let plansSeededPromise = null;

export async function ensurePlansSeeded() {
  if (!plansSeededPromise) {
    plansSeededPromise = _seedDefaultsOnce().catch((err) => {
      plansSeededPromise = null;
      throw err;
    });
  }
  return plansSeededPromise;
}

async function _seedDefaultsOnce() {
  const firestore = db();
  const plansCol = firestore.collection('plans');
  const snap = await plansCol.get();
  const existingIds = new Set(snap.docs.map((d) => d.id));

  const batch = firestore.batch();
  let writes = 0;

  for (const id of PLAN_ORDER) {
    if (!existingIds.has(id)) {
      batch.set(plansCol.doc(id), {
        ...DEFAULT_PLANS[id],
        updatedAt: Date.now(),
      });
      writes++;
    }
  }

  const payRef = firestore.collection('config').doc('payment');
  const paySnap = await payRef.get();
  if (!paySnap.exists) {
    batch.set(payRef, {
      ...DEFAULT_PAYMENT_CONFIG,
      updatedAt: Date.now(),
    });
    writes++;
  }

  const appRef = firestore.collection('config').doc('app');
  const appSnap = await appRef.get();
  if (!appSnap.exists) {
    batch.set(appRef, {
      ...DEFAULT_APP_CONFIG,
      updatedAt: Date.now(),
    });
    writes++;
  }

  if (writes > 0) await batch.commit();
}

export async function getAllPlans() {
  await ensurePlansSeeded();
  const snap = await db().collection('plans').get();
  const byId = {};
  snap.docs.forEach((d) => {
    const raw = d.data() || {};
    const base = DEFAULT_PLANS[d.id] || DEFAULT_PLANS.free;
    byId[d.id] = {
      ...base,
      ...raw,
      id: d.id,
      priceInr: Number.isFinite(Number(raw.priceInr)) ? Number(raw.priceInr) : base.priceInr,
      durationDays: Number.isFinite(Number(raw.durationDays)) ? Number(raw.durationDays) : base.durationDays,
      features: sanitizeFeatures(raw.features, base.features),
    };
  });
  return PLAN_ORDER.map((id) => byId[id] || DEFAULT_PLANS[id]);
}

export async function getPaymentConfig() {
  await ensurePlansSeeded();
  const snap = await db().collection('config').doc('payment').get();
  const data = snap.exists ? snap.data() : {};
  return {
    ...DEFAULT_PAYMENT_CONFIG,
    ...data,
  };
}

export async function getAppConfig() {
  await ensurePlansSeeded();
  const snap = await db().collection('config').doc('app').get();
  const data = snap.exists ? snap.data() : {};
  return {
    ...DEFAULT_APP_CONFIG,
    ...data,
    autoApproveNewUsers: data?.autoApproveNewUsers !== false,
  };
}

export async function getEffectivePlanForUser(userDoc) {
  const plans = await getAllPlans();
  const byId = Object.fromEntries(plans.map((p) => [p.id, p]));
  if (!userDoc) return { planId: 'free', plan: byId.free, isExpired: false, isAdmin: false };

  const isAdmin = !!userDoc.isAdmin;
  if (isAdmin) {
    return { planId: userDoc.plan || 'platinum', plan: byId.platinum, isExpired: false, isAdmin: true };
  }

  let planId = typeof userDoc.plan === 'string' && byId[userDoc.plan] ? userDoc.plan : 'free';
  let isExpired = false;
  if (planId !== 'free' && typeof userDoc.planExpiresAt === 'number' && userDoc.planExpiresAt <= Date.now()) {
    planId = 'free';
    isExpired = true;
  }

  return {
    planId,
    plan: byId[planId] || byId.free,
    isExpired,
    isAdmin: false,
  };
}

export async function requireUserCapability(uid, capKey, customMessage) {
  const snap = await db().collection('users').doc(uid).get();
  if (!snap.exists) throw new ApiError(403, 'Account not found.');
  const userDoc = snap.data();
  if (userDoc.rejected) throw new ApiError(403, 'This account is blocked.');

  const { planId, plan, isAdmin } = await getEffectivePlanForUser(userDoc);
  if (isAdmin) return { userDoc, planId, plan, isAdmin: true };

  if (!plan?.features?.[capKey]) {
    throw new ApiError(
      403,
      customMessage || `Plan expired — Your ${plan?.name || 'Free'} plan does not allow this action. Please upgrade or renew your plan.`
    );
  }
  return { userDoc, planId, plan, isAdmin: false };
}

export async function requireAdmin(req) {
  const decoded = await requireUser(req);
  const snap = await db().collection('users').doc(decoded.uid).get();
  if (!snap.exists || !snap.data()?.isAdmin) {
    throw new ApiError(403, 'Admin access required.');
  }
  return { uid: decoded.uid, user: snap.data() };
}
