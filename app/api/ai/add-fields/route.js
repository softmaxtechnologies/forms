import { NextResponse } from 'next/server';
import { handle, requireUser } from '@/lib/server';
import { ollamaChat } from '@/lib/ollama';
import { sanitizeFields } from '@/lib/forms';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const SYSTEM_PROMPT = `You are a form assistant. The user already has a partially built form and wants to add EXTRA fields to it.
Output ONLY a valid JSON object (no markdown, no backticks, no explanation) with this exact shape:

{
  "fields": [
    {
      "type": "short" | "long" | "email" | "number" | "date" | "radio" | "checkbox" | "dropdown" | "rating" | "location",
      "label": "string (the question)",
      "description": "string (help text, optional)",
      "required": true | false,
      "options": ["string"]
    }
  ]
}

Rules:
- Only generate NEW fields requested by the user that are NOT already in the existing fields list.
- Use only the field types listed above.
- For radio/checkbox/dropdown, ALWAYS include an "options" array with at least 2 options.
- For rating or location, do NOT include options.
- Output ONLY the JSON object. No other text.`;

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  await requireUserCapability(user.uid, 'canUseAi', 'Your current plan does not include AI assistant. Upgrade to Gold or Platinum.');
  const body = await req.json().catch(() => ({}));
  const prompt = String(body.prompt || '').slice(0, 2000);
  const title = String(body.title || 'Untitled form').slice(0, 200);
  const existing = Array.isArray(body.existingFields)
    ? body.existingFields.slice(0, 50).map((f) => `- [${f.type}] ${f.label}`).join('\n')
    : '';

  if (!prompt.trim()) {
    return NextResponse.json({ error: 'Please describe the fields you want to add.' }, { status: 400 });
  }

  let raw;
  try {
    raw = await ollamaChat(
      [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Existing form title: "${title}"\nExisting fields:\n${existing || '(none)'}\n\nExtra fields to add: ${prompt}`,
        },
      ],
      { json: true }
    );
  } catch (e) {
    console.error('[ai add fields] error:', e.message);
    return NextResponse.json({ error: `AI service error: ${e.message}` }, { status: 502 });
  }

  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return NextResponse.json({ error: 'AI did not return valid fields. Please try again.' }, { status: 422 });
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    return NextResponse.json({ error: 'AI returned malformed JSON. Please try again.' }, { status: 422 });
  }

  const fields = sanitizeFields(parsed.fields || []);
  if (!fields.length) {
    return NextResponse.json({ error: 'No valid fields generated. Please rephrase.' }, { status: 422 });
  }

  return NextResponse.json({ fields });
});
