import { NextResponse } from 'next/server';
import { ApiError, handle, requireUser } from '@/lib/server';
import { explainGoogleError, getUserAuth, uploadFileToDrive } from '@/lib/google';
import { getOwnedForm } from '@/lib/forms';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB cap for form header / section / question images

/**
 * POST /api/forms/:id/media
 * Owner uploads an image (form header, section header, or question image) directly into
 * their Google Drive and receives a viewable Drive URL + fileId to store in Firestore.
 */
export const POST = handle(async (req, ctx) => {
  const user = await requireUser(req);
  await requireUserCapability(
    user.uid,
    'canEditForms',
    'Upgrade your plan to upload form images and edit forms.'
  );
  const { id } = await ctx.params;
  const form = await getOwnedForm(id, user.uid);

  const formData = await req.formData().catch(() => null);
  const file = formData?.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw new ApiError(400, 'Please pick an image file to upload.');
  }

  const mimeType = String(file.type || 'image/jpeg').toLowerCase();
  if (!mimeType.startsWith('image/')) {
    throw new ApiError(400, 'Only image files (PNG, JPG, WebP, GIF) are allowed for headers and questions.');
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.length) throw new ApiError(400, 'Selected image is empty.');
  if (bytes.length > MAX_MEDIA_BYTES) {
    throw new ApiError(400, 'Image must be 10 MB or smaller.');
  }

  const auth = await getUserAuth(user.uid);
  if (!auth) {
    throw new ApiError(
      400,
      'Please connect Local Drive first so form images can be saved to your Google Drive.'
    );
  }

  try {
    const uploaded = await uploadFileToDrive(auth, {
      name: `${form.title || 'form'}_${file.name || 'image.png'}`.slice(0, 140),
      mimeType,
      bytes,
      folderName: 'Softmax Forms Media',
    });
    return NextResponse.json({ ok: true, ...uploaded });
  } catch (e) {
    console.error('[media upload]', e);
    throw new ApiError(502, explainGoogleError(e));
  }
});
