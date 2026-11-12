import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Public: what a respondent is allowed to see (no owner id, no sheet links).
export const GET = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const snap = await db().collection('forms').doc(id).get();
  if (!snap.exists) throw new ApiError(404, 'This form does not exist.');
  const f = snap.data();
  return NextResponse.json(
    {
      form: {
        id: snap.id,
        title: f.title,
        description: f.description || '',
        fields: f.fields || [],
        theme: f.theme || {},
        settings: {
          acceptResponses: f.settings?.acceptResponses !== false,
          requireSignin: !!f.settings?.requireSignin,
          oneResponsePerUser: !!f.settings?.oneResponsePerUser,
          captcha: !!f.settings?.captcha,
          storageMode: f.settings?.storageMode === 'sheet' ? 'sheet' : 'firestore',
          confirmationMessage: f.settings?.confirmationMessage || 'Thanks! Your response has been recorded.',
        },
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
});



// import { NextResponse } from 'next/server';
// import { db } from '@/lib/firebaseAdmin';
// import { ApiError, handle } from '@/lib/server';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// // Public: what a respondent is allowed to see (no owner id, no sheet links).
// export const GET = handle(async (req, ctx) => {
//   const { id } = await ctx.params;
//   const snap = await db().collection('forms').doc(id).get();
//   if (!snap.exists) throw new ApiError(404, 'This form does not exist.');
//   const f = snap.data();
//   return NextResponse.json(
//     {
//       form: {
//         id: snap.id,
//         title: f.title,
//         description: f.description || '',
//         fields: f.fields || [],
//         theme: f.theme || {},
//         settings: {
//           acceptResponses: f.settings?.acceptResponses !== false,
//           requireSignin: !!f.settings?.requireSignin,
//           oneResponsePerUser: !!f.settings?.oneResponsePerUser,
//           captcha: !!f.settings?.captcha,
//           confirmationMessage: f.settings?.confirmationMessage || 'Thanks! Your response has been recorded.',
//         },
//       },
//     },
//     { headers: { 'Cache-Control': 'no-store' } }
//   );
// });
