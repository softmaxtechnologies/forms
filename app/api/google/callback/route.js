import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import { adminAuth, db } from '@/lib/firebaseAdmin';
import { newOAuthClient, appUrl } from '@/lib/google';
import { verifyState } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function emailFromIdToken(idToken) {
  try {
    if (!idToken) return null;
    const payload = JSON.parse(Buffer.from(String(idToken).split('.')[1] || '', 'base64url').toString());
    return payload?.email || null;
  } catch {
    return null;
  }
}

// Step 2: Google redirects here after the user clicks "Allow".
export async function GET(req) {
  const url = new URL(req.url);
  const rawOrigin = appUrl(req);
  const state = verifyState(url.searchParams.get('state'));
  const targetOrigin = state?.origin || rawOrigin;
  const back = (status, reason = '') =>
    NextResponse.redirect(
      `${targetOrigin}/dashboard?google=${encodeURIComponent(status)}${reason ? `&reason=${encodeURIComponent(reason)}` : ''}`
    );

  const oauthError = url.searchParams.get('error');
  const code = url.searchParams.get('code');
  if (oauthError) return back('error', oauthError);
  if (!code) return back('error', 'missing_code');
  if (!state?.uid) return back('error', 'state_invalid');

  try {
    const redirectUri = state.redirectUri || `${targetOrigin}/api/google/callback`;
    const client = newOAuthClient(redirectUri);
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);

    const granted = String(tokens.scope || '');
    if (!granted.includes('auth/drive.file') && !granted.includes('auth/spreadsheets')) {
      return back('scope'); // user un-ticked permission box
    }

    let googleEmail = emailFromIdToken(tokens.id_token);
    if (!googleEmail) {
      try {
        const info = await google.oauth2({ version: 'v2', auth: client }).userinfo.get();
        googleEmail = info.data.email || null;
      } catch {
        try {
          const fbUser = await adminAuth().getUser(state.uid);
          googleEmail = fbUser.email || null;
        } catch {
          googleEmail = null;
        }
      }
    }

    const ref = db().collection('private').doc(state.uid);
    const existing = (await ref.get()).data() || {};
    const refreshToken = tokens.refresh_token || existing.googleRefreshToken;
    if (!refreshToken) return back('error', 'no_refresh_token');

    await ref.set(
      {
        googleRefreshToken: refreshToken,
        googleEmail,
        googleConnectedAt: Date.now(),
      },
      { merge: true }
    );
    return back('connected');
  } catch (e) {
    console.error('[google callback]', e);
    const rawMsg = String(e?.response?.data?.error || e?.message || 'callback_failed').slice(0, 80);
    return back('error', rawMsg);
  }
}
