import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const VALID_REASONS = ['spam', 'phishing', 'scam', 'harassment', 'inappropriate', 'other'];

export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));

  const formSnap = await db().collection('forms').doc(id).get();
  if (!formSnap.exists) throw new ApiError(404, 'Form not found.');
  const form = formSnap.data() || {};

  let ownerData = null;
  if (form.ownerId) {
    const ownerSnap = await db().collection('users').doc(form.ownerId).get();
    if (ownerSnap.exists) ownerData = ownerSnap.data();
  }
  if (form.ownerIsAdmin || ownerData?.isAdmin) {
    throw new ApiError(403, 'Official Admin forms cannot be reported.');
  }

  const reason = VALID_REASONS.includes(body.reason) ? body.reason : 'other';
  const details = String(body.details || '').trim().slice(0, 1000);
  const reporterEmail = String(body.reporterEmail || '').trim().slice(0, 200);
  if (!details && reason === 'other') {
    throw new ApiError(400, 'Please describe the issue in details.');
  }

  const report = {
    formId: id,
    formTitle: String(form.title || 'Untitled form').slice(0, 200),
    ownerId: form.ownerId || null,
    ownerEmail: ownerData?.email || null,
    ownerName: ownerData?.name || null,
    reason,
    details,
    reporterEmail: reporterEmail || null,
    status: 'open',
    createdAt: Date.now(),
  };

  const ref = await db().collection('abuse_reports').add(report);
  return NextResponse.json({ ok: true, id: ref.id });
});
