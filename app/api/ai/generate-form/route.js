import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server';
import { ollamaChat } from '@/lib/ollama';
import { sanitizeFields } from '@/lib/forms';
import { FIELD_TYPES } from '@/lib/shared';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are a form generator. Given a user's description, output ONLY a valid JSON object (no markdown, no backticks, no explanation) with this exact shape:

{
  "title": "string (max 200 chars)",
  "description": "string (max 2000 chars, optional)",
  "fields": [
    {
      "type": "short" | "long" | "email" | "number" | "date" | "radio" | "checkbox" | "dropdown" | "rating",
      "label": "string (the question)",
      "description": "string (help text, optional)",
      "required": true | false,
      "options": ["string"]
    }
  ]
}

Rules:
- Use only the field types listed above.
- For radio/checkbox/dropdown, ALWAYS include an "options" array with at least 2 options.
- For rating, do NOT include options.
- Keep labels concise and clear.
- Generate 3–8 fields unless the user explicitly asks for more or fewer.
- Output ONLY the JSON object. No other text.`;

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  await requireUserCapability(user.uid, 'canUseAi', 'Your current plan does not include AI form builder. Upgrade to Gold or Platinum.');
  const body = await req.json().catch(() => ({}));
  const prompt = String(body.prompt || '').slice(0, 2000);
  if (!prompt.trim()) {
    return NextResponse.json({ error: 'Please describe the form you want.' }, { status: 400 });
  }

  let raw;
  try {
    raw = await ollamaChat(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      { json: true }
    );
  } catch (e) {
    console.error('[ai generate form] ollama error:', e.message);
    return NextResponse.json(
      { error: `AI service error: ${e.message}` },
      { status: 502 }
    );
  }

  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error('[ai generate form] no JSON in response:', raw.slice(0, 400));
    return NextResponse.json(
      { error: 'AI did not return a valid form. Please rephrase your prompt.' },
      { status: 422 }
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch (e) {
    console.error('[ai generate form] JSON parse failed:', e.message);
    return NextResponse.json(
      { error: 'AI returned malformed JSON. Please try again.' },
      { status: 422 }
    );
  }

  const fields = sanitizeFields(parsed.fields || []);
  if (!fields.length) {
    return NextResponse.json(
      { error: 'AI did not generate any valid questions. Please try again.' },
      { status: 422 }
    );
  }

  return NextResponse.json({
    form: {
      title: String(parsed.title || '').trim().slice(0, 200) || 'AI-generated form',
      description: String(parsed.description || '').slice(0, 2000),
      fields,
    },
  });
});