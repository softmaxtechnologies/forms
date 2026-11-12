import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, getUser, handle } from '@/lib/server';
import { verifyCaptcha } from '@/lib/captcha';
import { getUserAuth, appendRow } from '@/lib/google';
import { validateAnswers, buildRow } from '@/lib/forms';
import { genId } from '@/lib/shared';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Public: a respondent submits the form.
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));

  const formRef = db().collection('forms').doc(id);
  const snap = await formRef.get();
  if (!snap.exists) throw new ApiError(404, 'This form does not exist.');
  const form = { id: snap.id, ...snap.data() };
  const settings = form.settings || {};
  const storageMode = settings.storageMode === 'sheet' ? 'sheet' : 'firestore';

  if (settings.acceptResponses === false) {
    throw new ApiError(403, 'This form is not accepting responses right now.');
  }

  // Honeypot: real people never fill the hidden "website" input. Pretend success to bots.
  if (body.website) return NextResponse.json({ ok: true, message: settings.confirmationMessage });

  // 1) sign-in requirement
  let respondent = null;
  if (settings.requireSignin) {
    respondent = await getUser(req, { optional: true });
    if (!respondent) throw new ApiError(401, 'Please sign in to submit this form.');
  }

  // 2) captcha
  if (settings.captcha && !verifyCaptcha(body.captchaToken, body.captchaAnswer)) {
    throw new ApiError(400, 'Captcha answer is wrong or expired. Please try again.', { captcha: true });
  }

  // 3) validate answers against the form definition
  const { answers, errors } = validateAnswers(form, body.answers);
  if (Object.keys(errors).length) {
    throw new ApiError(400, 'Please fix the highlighted questions.', { fields: errors });
  }

  /* ------------------------------------------------------------ SHEET-ONLY MODE */
  if (storageMode === 'sheet') {
    if (!form.sheetId) throw new ApiError(400, 'This form is not linked to a Google Sheet yet.');
    const auth = await getUserAuth(form.ownerId);
    if (!auth) throw new ApiError(400, 'The form owner needs to reconnect Google Drive.');

    // Build response object with a unique rowId
    const response = {
      rowId: genId('r'),
      submittedAt: Date.now(),
      answers,
      respondentUid: respondent?.uid || null,
      respondentEmail: respondent?.email || null,
    };

    try {
      await appendRow(auth, form.sheetId, buildRow(form, response));
      await formRef.update({ responseCount: FieldValue.increment(1) });
    } catch (e) {
      console.error('[sheet-only submit]', e?.message);
      throw new ApiError(502, 'Could not save your response to the Google Sheet. Please try again.');
    }

    return NextResponse.json({ ok: true, message: settings.confirmationMessage });
  }

  /* ------------------------------------------------------------ FIRESTORE MODE */
  // 4) one response per person
  const col = formRef.collection('responses');
  if (settings.requireSignin && settings.oneResponsePerUser) {
    const existing = await col.where('respondentUid', '==', respondent.uid).limit(1).get();
    if (!existing.empty) throw new ApiError(409, 'You have already submitted a response to this form.');
  }

  // 5) store the response (Firestore backup) ...
  const response = {
    submittedAt: Date.now(),
    answers,
    respondentUid: respondent?.uid || null,
    respondentEmail: respondent?.email || null,
    sheetSynced: false,
  };
  const ref = col.doc();
  await ref.set(response);
  await formRef.update({ responseCount: FieldValue.increment(1) });

  // 6) ... and append a row to the owner's Google Sheet
  if (form.sheetId) {
    try {
      const auth = await getUserAuth(form.ownerId);
      if (auth) {
        await appendRow(auth, form.sheetId, buildRow(form, response));
        await ref.update({ sheetSynced: true });
      }
    } catch (e) {
      // The response is safe in Firestore; the owner can press "Re-sync sheet" later.
      console.error('[append row failed]', e?.message);
    }
  }

  return NextResponse.json({ ok: true, message: settings.confirmationMessage });
});









// import { NextResponse } from 'next/server';
// import { FieldValue } from 'firebase-admin/firestore';
// import { db } from '@/lib/firebaseAdmin';
// import { ApiError, getUser, handle } from '@/lib/server';
// import { verifyCaptcha } from '@/lib/captcha';
// import { getUserAuth, appendRow } from '@/lib/google';
// import { validateAnswers, buildRow } from '@/lib/forms';

// export const dynamic = 'force-dynamic';
// export const runtime = 'nodejs';

// // Public: a respondent submits the form.
// export const POST = handle(async (req, ctx) => {
//   const { id } = await ctx.params;
//   const body = await req.json().catch(() => ({}));

//   const formRef = db().collection('forms').doc(id);
//   const snap = await formRef.get();
//   if (!snap.exists) throw new ApiError(404, 'This form does not exist.');
//   const form = { id: snap.id, ...snap.data() };
//   const settings = form.settings || {};

//   if (settings.acceptResponses === false) {
//     throw new ApiError(403, 'This form is not accepting responses right now.');
//   }

//   // Honeypot: real people never fill the hidden "website" input. Pretend success to bots.
//   if (body.website) return NextResponse.json({ ok: true, message: settings.confirmationMessage });

//   // 1) sign-in requirement
//   let respondent = null;
//   if (settings.requireSignin) {
//     respondent = await getUser(req, { optional: true });
//     if (!respondent) throw new ApiError(401, 'Please sign in to submit this form.');
//   }

//   // 2) captcha
//   if (settings.captcha && !verifyCaptcha(body.captchaToken, body.captchaAnswer)) {
//     throw new ApiError(400, 'Captcha answer is wrong or expired. Please try again.', { captcha: true });
//   }

//   // 3) validate answers against the form definition
//   const { answers, errors } = validateAnswers(form, body.answers);
//   if (Object.keys(errors).length) {
//     throw new ApiError(400, 'Please fix the highlighted questions.', { fields: errors });
//   }

//   // 4) one response per person
//   const col = formRef.collection('responses');
//   if (settings.requireSignin && settings.oneResponsePerUser) {
//     const existing = await col.where('respondentUid', '==', respondent.uid).limit(1).get();
//     if (!existing.empty) throw new ApiError(409, 'You have already submitted a response to this form.');
//   }

//   // 5) store the response (Firestore backup) ...
//   const response = {
//     submittedAt: Date.now(),
//     answers,
//     respondentUid: respondent?.uid || null,
//     respondentEmail: respondent?.email || null,
//     sheetSynced: false,
//   };
//   const ref = col.doc();
//   await ref.set(response);
//   await formRef.update({ responseCount: FieldValue.increment(1) });

//   // 6) ... and append a row to the owner's Google Sheet
//   if (form.sheetId) {
//     try {
//       const auth = await getUserAuth(form.ownerId);
//       if (auth) {
//         await appendRow(auth, form.sheetId, buildRow(form, response));
//         await ref.update({ sheetSynced: true });
//       }
//     } catch (e) {
//       // The response is safe in Firestore; the owner can press "Re-sync sheet" later.
//       console.error('[append row failed]', e?.message);
//     }
//   }

//   return NextResponse.json({ ok: true, message: settings.confirmationMessage });
// });
