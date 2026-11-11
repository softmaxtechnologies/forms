import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '@/lib/firebaseAdmin';
import { handle, requireUser } from '@/lib/server';
import { newOAuthClient } from '@/lib/google';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  const ref = db().collection('private').doc(user.uid);
  const snap = await ref.get();
  const token = snap.exists ? snap.data().googleRefreshToken : null;

  if (token) {
    try {
      await newOAuthClient().revokeToken(token);
    } catch {
      /* token may already be revoked - ignore */
    }
  }
  await ref.set(
    {
      googleRefreshToken: FieldValue.delete(),
      googleEmail: FieldValue.delete(),
      googleConnectedAt: FieldValue.delete(),
    },
    { merge: true }
  );
  return NextResponse.json({ ok: true });
});
