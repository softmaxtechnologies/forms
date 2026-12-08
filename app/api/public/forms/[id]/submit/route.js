import { NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, getUser, handle } from '@/lib/server';
import { verifyCaptcha } from '@/lib/captcha';
import { getUserAuth, appendRow, readSheetHeaders } from '@/lib/google';
import {
  validateAnswers,
  buildRow,
  buildRowForHeaders,
  buildHeaders,
  syncSheetHeaders,
} from '@/lib/forms';
import { genId } from '@/lib/shared';
import { requireUserCapability } from '@/lib/plans';
import { sendNewResponsePush } from '@/lib/fcm';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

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

  const { plan: ownerPlan, isAdmin: ownerIsAdmin } = await requireUserCapability(
    form.ownerId,
    'canCollectResponses',
    'This form is temporarily paused because its owner plan is inactive.'
  );
  if (
    !ownerIsAdmin &&
    typeof ownerPlan?.features?.maxResponsesPerForm === 'number' &&
    ownerPlan.features.maxResponsesPerForm >= 0 &&
    (form.responseCount || 0) >= ownerPlan.features.maxResponsesPerForm
  ) {
    throw new ApiError(403, 'This form has reached its monthly response limit.');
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

  const rawSubId = typeof body.submissionId === 'string' ? body.submissionId.trim() : '';
  const clientSubmissionId = /^[a-zA-Z0-9_-]{6,64}$/.test(rawSubId) ? rawSubId : '';

  let savedResponseId = '';
  let syncedToSheetDirect = false;

  /* ------------------------------------------------------------ SHEET / LOCAL STORAGE MODE */
  if (storageMode === 'sheet' && form.sheetId) {
    try {
      const auth = await getUserAuth(form.ownerId);
      if (auth) {
        const rowId = clientSubmissionId || genId('r');
        const sheetResp = {
          id: rowId,
          rowId,
          submittedAt: Date.now(),
          answers,
          respondentUid: respondent?.uid || null,
          respondentEmail: respondent?.email || null,
        };

        let actualHeaders = await readSheetHeaders(auth, form.sheetId).catch(() => []);
        const hasRowIdCol = actualHeaders.some((h) => h.toLowerCase() === 'row id' || h.toLowerCase() === 'id');
        if (!actualHeaders.length || !hasRowIdCol) {
          await syncSheetHeaders(form, form, form.ownerId);
          actualHeaders = buildHeaders(form);
        }

        const rowValues = actualHeaders.length
          ? buildRowForHeaders(form, sheetResp, actualHeaders)
          : buildRow(form, sheetResp);
        await appendRow(auth, form.sheetId, rowValues);
        savedResponseId = sheetResp.rowId;
        syncedToSheetDirect = true;

        await formRef.update({ responseCount: FieldValue.increment(1) }).catch((err) => {
          console.warn('[sheet responseCount update]', err?.message);
        });
      }
    } catch (e) {
      // Fall back gracefully to Firestore storage instead of failing submission.
      console.warn('[sheet submit fallback to firestore]', e?.message);
    }
  }

  if (!syncedToSheetDirect) {
    /* ------------------------------------------------------------ FIRESTORE FALLBACK / CLOUD MODE */
    const col = formRef.collection('responses');
    const ref = clientSubmissionId ? col.doc(clientSubmissionId) : col.doc();

    if (clientSubmissionId) {
      const existingById = await ref.get();
      if (existingById.exists) {
        return NextResponse.json({
          ok: true,
          message: settings.confirmationMessage,
          responseId: ref.id,
          duplicate: true,
        });
      }
    }

    if (storageMode === 'firestore' && settings.requireSignin && settings.oneResponsePerUser) {
      const existing = await col.where('respondentUid', '==', respondent.uid).limit(1).get();
      if (!existing.empty) throw new ApiError(409, 'You have already submitted a response to this form.');
    }

    const response = {
      submittedAt: Date.now(),
      answers,
      respondentUid: respondent?.uid || null,
      respondentEmail: respondent?.email || null,
      sheetSynced: false,
    };
    try {
      await ref.create(response);
    } catch (err) {
      // Firestore ALREADY_EXISTS (code 6) on concurrent retry with same submissionId
      if (err?.code === 6 || String(err?.message || '').includes('ALREADY_EXISTS')) {
        return NextResponse.json({
          ok: true,
          message: settings.confirmationMessage,
          responseId: ref.id,
          duplicate: true,
        });
      }
      throw err;
    }
    await formRef.update({ responseCount: FieldValue.increment(1) }).catch((err) => {
      console.warn('[firestore responseCount update]', err?.message);
    });
    savedResponseId = ref.id;

    if (form.sheetId && storageMode === 'firestore') {
      try {
        const auth = await getUserAuth(form.ownerId);
        if (auth) {
          const actualHeaders = await readSheetHeaders(auth, form.sheetId).catch(() => []);
          const rowValues = actualHeaders.length
            ? buildRowForHeaders(form, { ...response, id: ref.id, rowId: ref.id }, actualHeaders)
            : buildRow(form, { ...response, id: ref.id, rowId: ref.id });
          await appendRow(auth, form.sheetId, rowValues);
          await ref.update({ sheetSynced: true });
        }
      } catch (e) {
        console.warn('[append row failed]', e?.message);
      }
    }
  }

  // Send real-time FCM push notification to the form owner
  try {
    await sendNewResponsePush({
      ownerId: form.ownerId,
      formId: form.id,
      formTitle: form.title,
      responseId: savedResponseId,
      totalCount: (form.responseCount || 0) + 1,
    });
  } catch (e) {
    console.warn('[fcm push]', e?.message);
  }

  return NextResponse.json({ ok: true, message: settings.confirmationMessage, responseId: savedResponseId });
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
