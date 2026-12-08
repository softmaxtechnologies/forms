import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { getEffectivePlanForUser } from '@/lib/plans';
import { ApiError, handle } from '@/lib/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Public: what a respondent is allowed to see (no owner id, no sheet links).
export const GET = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const snap = await db().collection('forms').doc(id).get();
  if (!snap.exists) throw new ApiError(404, 'This form does not exist.');
  const f = snap.data();

  let planExpired = false;
  let isAdminForm = !!f.ownerIsAdmin;
  if (f.ownerId) {
    const ownerSnap = await db().collection('users').doc(f.ownerId).get();
    if (!ownerSnap.exists) {
      planExpired = true;
    } else {
      const ownerData = ownerSnap.data();
      if (ownerData?.isAdmin) isAdminForm = true;
      if (ownerData?.rejected) {
        planExpired = true;
      } else {
        const eff = await getEffectivePlanForUser(ownerData);
        const maxResp = eff.plan?.features?.maxResponsesPerForm;
        const limitHit =
          !eff.isAdmin && typeof maxResp === 'number' && maxResp >= 0 && (f.responseCount || 0) >= maxResp;
        planExpired = !eff.isAdmin && (!eff.plan?.features?.canCollectResponses || limitHit);
      }
    }
  }

  return NextResponse.json(
    {
      form: {
        id: snap.id,
        title: f.title,
        description: f.description || '',
        headerImageUrl: f.headerImageUrl || null,
        headerImageDriveId: f.headerImageDriveId || null,
        fields: f.fields || [],
        theme: f.theme || {},
        planExpired,
        isAdminForm,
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
