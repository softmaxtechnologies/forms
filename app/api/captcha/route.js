import { NextResponse } from 'next/server';
import { createCaptcha } from '@/lib/captcha';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(createCaptcha(), { headers: { 'Cache-Control': 'no-store' } });
}
