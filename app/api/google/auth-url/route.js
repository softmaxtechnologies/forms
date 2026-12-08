import { NextResponse } from 'next/server';
import { handle, requireUser, signState } from '@/lib/server';
import { newOAuthClient, appUrl, GOOGLE_SCOPES } from '@/lib/google';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Step 1 of "Connect Google Drive": returns the Google consent-screen URL.
export const POST = handle(async (req) => {
  const user = await requireUser(req);
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json(
      { error: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are missing in the server environment.' },
      { status: 500 }
    );
  }
  const origin = appUrl(req);
  const redirectUri = `${origin}/api/google/callback`;
  const state = signState({
    uid: user.uid,
    origin,
    redirectUri,
    exp: Date.now() + 10 * 60 * 1000,
  });
  const url = newOAuthClient(redirectUri).generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent', // always returns a refresh_token
    scope: GOOGLE_SCOPES,
    include_granted_scopes: true,
    state,
  });
  return NextResponse.json({ url });
});
