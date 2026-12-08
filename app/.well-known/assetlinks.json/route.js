import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const raw = process.env.ANDROID_ASSETLINKS_SHA256 || '';
  const fingerprints = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const statement = [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'in.softmax.forms.softmax_forms_app',
        ...(fingerprints.length > 0 ? { sha256_cert_fingerprints: fingerprints } : {}),
      },
    },
  ];

  return NextResponse.json(statement, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
