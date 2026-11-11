// Small helpers for API routes (server only).
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { adminAuth } from './firebaseAdmin';

export class ApiError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

/** Wrap a route handler so thrown ApiErrors become clean JSON responses. */
export function handle(fn) {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json({ error: e.message, ...(e.extra || {}) }, { status: e.status });
      }
      console.error('[api error]', e);
      return NextResponse.json({ error: 'Something went wrong on the server.' }, { status: 500 });
    }
  };
}

/** Verify the Firebase ID token sent as `Authorization: Bearer <token>`. */
export async function getUser(req, { optional = false } = {}) {
  const header = req.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    if (optional) return null;
    throw new ApiError(401, 'Please sign in.');
  }
  try {
    return await adminAuth().verifyIdToken(match[1]);
  } catch {
    if (optional) return null;
    throw new ApiError(401, 'Your session expired. Please sign in again.');
  }
}

export const requireUser = (req) => getUser(req);

const secret = () => process.env.APP_SECRET || 'dev-only-secret-change-me';

/** Signed, tamper-proof state value (used for the Google OAuth round trip). */
export function signState(obj) {
  const body = Buffer.from(JSON.stringify(obj)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyState(value) {
  try {
    const [body, sig] = String(value).split('.');
    const expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
    const a = Buffer.from(sig || '');
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const obj = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (obj.exp && Date.now() > obj.exp) return null;
    return obj;
  } catch {
    return null;
  }
}
