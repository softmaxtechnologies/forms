import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { db } from '@/lib/firebaseAdmin';
import { newOAuthClient, appUrl } from '@/lib/google';
import { verifyState } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Step 2: Google redirects here after the user clicks "Allow".
export async function GET(req) {
  const url = new URL(req.url);
  const back = (status) => NextResponse.redirect(`${appUrl()}/dashboard?google=${status}`);

  const code = url.searchParams.get('code');
  const state = verifyState(url.searchParams.get('state'));
  if (url.searchParams.get('error') || !code || !state?.uid) return back('error');

  try {
    const client = newOAuthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const granted = String(tokens.scope || '');
    if (!granted.includes('auth/spreadsheets') || !granted.includes('auth/drive.file')) {
      return back('scope'); // user un-ticked a permission box
    }

    const info = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();

    const ref = db().collection('private').doc(state.uid);
    const existing = (await ref.get()).data() || {};
    const refreshToken = tokens.refresh_token || existing.googleRefreshToken;
    if (!refreshToken) return back('error');

    await ref.set(
      {
        googleRefreshToken: refreshToken,
        googleEmail: info.data.email || null,
        googleConnectedAt: Date.now(),
      },
      { merge: true }
    );
    return back('connected');
  } catch (e) {
    console.error('[google callback]', e);
    return back('error');
  }
}
