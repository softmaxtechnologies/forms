import { NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { ApiError, handle } from '@/lib/server';
import { explainGoogleError, getUserAuth, uploadFileToDrive } from '@/lib/google';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function matchesAllowedType(mimeType, name, allowed) {
  if (!allowed || allowed === 'all') return true;
  const mime = String(mimeType || '').toLowerCase();
  const ext = String(name || '').toLowerCase();
  if (allowed === 'image') {
    return mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(ext);
  }
  if (allowed === 'doc') {
    return (
      mime.includes('pdf') ||
      mime.includes('word') ||
      mime.includes('document') ||
      mime.includes('spreadsheet') ||
      mime.includes('excel') ||
      mime.startsWith('text/') ||
      /\.(pdf|docx?|xlsx?|csv|txt|rtf|ppt|pptx)$/.test(ext)
    );
  }
  return true;
}

/**
 * POST /api/public/forms/:id/upload
 * Public respondent uploads a file for a "File upload" question.
 * Enforces the field's maxSizeMb limit and stores the file inside the owner's Google Drive,
 * returning the Drive link + fileId to be saved in Firestore & spreadsheet answers.
 */
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const snap = await db().collection('forms').doc(id).get();
  if (!snap.exists) throw new ApiError(404, 'This form does not exist.');
  const form = { id: snap.id, ...snap.data() };

  if (form.settings?.acceptResponses === false) {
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

  const formData = await req.formData().catch(() => null);
  const fieldId = String(formData?.get('fieldId') || '');
  const file = formData?.get('file');
  if (!fieldId || !file || typeof file.arrayBuffer !== 'function') {
    throw new ApiError(400, 'Please pick a file to upload.');
  }

  const field = (form.fields || []).find((f) => f.id === fieldId && (f.type === 'file' || f.type === 'payment'));
  if (!field) {
    throw new ApiError(400, 'Invalid file upload question.');
  }

  const maxSizeMb = field.type === 'payment' ? 10 : Math.min(25, Math.max(1, Number(field.maxSizeMb) || 5));
  const maxBytes = maxSizeMb * 1024 * 1024;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.length) throw new ApiError(400, 'Selected file is empty.');
  if (bytes.length > maxBytes) {
    throw new ApiError(
      400,
      `File exceeds the ${maxSizeMb} MB limit set on this question.`
    );
  }

  const fileName = String(file.name || 'attachment').slice(0, 160);
  const mimeType = String(file.type || 'application/octet-stream').toLowerCase();
  const allowedType = field.type === 'payment' ? 'image' : field.allowedFileTypes;
  if (!matchesAllowedType(mimeType, fileName, allowedType)) {
    throw new ApiError(
      400,
      allowedType === 'image'
        ? 'Only image files are allowed for this question.'
        : 'Only document files (PDF, Word, Excel, Text) are allowed for this question.'
    );
  }

  const auth = await getUserAuth(form.ownerId);
  if (!auth) {
    throw new ApiError(
      400,
      'Form owner has not connected Local Drive yet for file uploads.'
    );
  }

  try {
    const uploaded = await uploadFileToDrive(auth, {
      name: `${form.title || 'form'}_${fileName}`.slice(0, 180),
      mimeType,
      bytes,
      folderName: 'Softmax Forms Uploads',
    });
    return NextResponse.json({
      ok: true,
      fileId: uploaded.fileId,
      url: uploaded.webViewLink,
      previewUrl: uploaded.imageUrl,
      name: uploaded.name,
      size: uploaded.size,
      mimeType: uploaded.mimeType,
    });
  } catch (e) {
    console.error('[public upload]', e);
    throw new ApiError(502, explainGoogleError(e));
  }
});
