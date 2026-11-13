import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { handle, requireUser } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Get-or-create the user's profile row.
// NEW users start with approved: false, rejected: false.
// Admin approves manually by editing the `approved` field in Firestore.
async function loadProfile(decoded) {
  const uid = decoded.uid;
  const ref = db().collection('users').doc(uid);
  const snap = await ref.get();
  const now = Date.now();
  const fallbackName =
    decoded.name || (decoded.email || '').split('@')[0] || 'User';

  let data;
  if (!snap.exists) {
    data = {
      uid,
      name: String(fallbackName).slice(0, 80),
      email: decoded.email || null,
      photoURL: decoded.picture || null,
      provider: decoded.firebase?.sign_in_provider || 'google.com',
      plan: 'free',
      approved: false,   // ⬅️ new users need admin approval
      rejected: false,   // ⬅️ admin can set true to permanently block
      createdAt: now,
      lastLoginAt: now,
    };
    await ref.set(data);
  } else {
    data = snap.data();
    const patch = { lastLoginAt: now };
    if (!data.photoURL && decoded.picture) patch.photoURL = decoded.picture;
    // Backfill for existing docs so old rows behave the same
    if (typeof data.approved !== 'boolean') patch.approved = false;
    if (typeof data.rejected !== 'boolean') patch.rejected = false;
    await ref.update(patch);
    data = { ...data, ...patch };
  }

  const priv = await db().collection('private').doc(uid).get();
  const p = priv.exists ? priv.data() : {};

  return {
    ...data,
    googleConnected: !!p.googleRefreshToken,
    googleEmail: p.googleEmail || null,
  };
}

export const POST = handle(async (req) => {
  const decoded = await requireUser(req);
  const profile = await loadProfile(decoded);
  return NextResponse.json({ profile });
});

export const GET = handle(async (req) => {
  const decoded = await requireUser(req);
  return NextResponse.json({ profile: await loadProfile(decoded) });
});









// import { NextResponse } from 'next/server';
// import { db } from '@/lib/firebaseAdmin';
// import { handle, requireUser } from '@/lib/server';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// // The "users table": one document per account in the `users` collection (id = Firebase uid).
// async function loadProfile(decoded, name, setName) {
//   const uid = decoded.uid;
//   const ref = db().collection('users').doc(uid);
//   const snap = await ref.get();
//   const now = Date.now();
//   const fallbackName = decoded.name || (decoded.email || '').split('@')[0] || 'User';

//   let data;
//   if (!snap.exists) {
//     data = {
//       uid,
//       name: String(name || fallbackName).slice(0, 80),
//       email: decoded.email || null,
//       photoURL: decoded.picture || null,
//       provider: decoded.firebase?.sign_in_provider || null,
//       plan: 'free',
//       createdAt: now,
//       lastLoginAt: now,
//     };
//     await ref.set(data);
//   } else {
//     data = snap.data();
//     const patch = { lastLoginAt: now };
//     if (setName && name) patch.name = String(name).slice(0, 80);
//     if (!data.photoURL && decoded.picture) patch.photoURL = decoded.picture;
//     await ref.update(patch);
//     data = { ...data, ...patch };
//   }

//   const priv = await db().collection('private').doc(uid).get();
//   const p = priv.exists ? priv.data() : {};
//   return { ...data, googleConnected: !!p.googleRefreshToken, googleEmail: p.googleEmail || null };
// }

// export const POST = handle(async (req) => {
//   const decoded = await requireUser(req);
//   const body = await req.json().catch(() => ({}));
//   const profile = await loadProfile(decoded, body.name, !!body.setName);
//   return NextResponse.json({ profile });
// });

// export const GET = handle(async (req) => {
//   const decoded = await requireUser(req);
//   return NextResponse.json({ profile: await loadProfile(decoded) });
// });







// // import { NextResponse } from 'next/server';
// // import { db } from '@/lib/firebaseAdmin';
// // import { handle, requireUser } from '@/lib/server';

// // export const dynamic = 'force-dynamic';
// // export const runtime = 'nodejs';

// // // The "users table": one document per account in the `users` collection (id = Firebase uid).
// // async function loadProfile(decoded, name, setName) {
// //   const uid = decoded.uid;
// //   const ref = db().collection('users').doc(uid);
// //   const snap = await ref.get();
// //   const now = Date.now();
// //   const fallbackName = decoded.name || (decoded.email || '').split('@')[0] || 'User';

// //   let data;
// //   if (!snap.exists) {
// //     data = {
// //       uid,
// //       name: String(name || fallbackName).slice(0, 80),
// //       email: decoded.email || null,
// //       photoURL: decoded.picture || null,
// //       provider: decoded.firebase?.sign_in_provider || null,
// //       plan: 'free',
// //       createdAt: now,
// //       lastLoginAt: now,
// //     };
// //     await ref.set(data);
// //   } else {
// //     data = snap.data();
// //     const patch = { lastLoginAt: now };
// //     if (setName && name) patch.name = String(name).slice(0, 80);
// //     if (!data.photoURL && decoded.picture) patch.photoURL = decoded.picture;
// //     await ref.update(patch);
// //     data = { ...data, ...patch };
// //   }

// //   const priv = await db().collection('private').doc(uid).get();
// //   const p = priv.exists ? priv.data() : {};
// //   return { ...data, googleConnected: !!p.googleRefreshToken, googleEmail: p.googleEmail || null };
// // }

// // export const POST = handle(async (req) => {
// //   const decoded = await requireUser(req);
// //   const body = await req.json().catch(() => ({}));
// //   const profile = await loadProfile(decoded, body.name, !!body.setName);
// //   return NextResponse.json({ profile });
// // });

// // export const GET = handle(async (req) => {
// //   const decoded = await requireUser(req);
// //   return NextResponse.json({ profile: await loadProfile(decoded) });
// // });
