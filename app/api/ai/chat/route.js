import { NextResponse } from 'next/server';
import { ApiError, handle, requireUser } from '@/lib/server';
import { ollamaChat } from '@/lib/ollama';
import { getOwnedForm, listResponses, readSheetResponses } from '@/lib/forms';
import { requireUserCapability } from '@/lib/plans';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = handle(async (req) => {
  const user = await requireUser(req);
  await requireUserCapability(
    user.uid,
    'canUseAi',
    'Upgrade your plan to use Softmax AI Assistant (or enable AI for Free plan in Admin Console).'
  );
  const body = await req.json().catch(() => ({}));
  const message = String(body.message || '').slice(0, 4000);
  if (!message.trim()) throw new ApiError(400, 'Message is required.');

  let context =
    'You are a helpful assistant for Softmax Forms, a form builder app. Answer clearly and concisely. Use plain text, no markdown headers. Keep answers under 200 words unless the user asks for details.';

  if (body.formId) {
    const form = await getOwnedForm(body.formId, user.uid);
    let responses = await listResponses(form.id, { limit: 20, order: 'desc' });
    if (!responses.length && form.settings?.storageMode === 'sheet' && form.sheetId) {
      responses = await readSheetResponses(form, user.uid, { limit: 20 }).catch(() => []);
    }
    if (!responses.length && Array.isArray(body.recentResponses)) {
      responses = body.recentResponses
        .filter((r) => r && typeof r === 'object')
        .slice(0, 20);
    }

    const fieldsSummary = form.fields
      .map((f, i) => `${i + 1}. [${f.type}] ${f.label}${f.required ? ' (required)' : ''}`)
      .join('\n');

    const responseSummary = responses
      .slice(0, 10)
      .map((r, i) => {
        const answers = form.fields
          .map((f) => `${f.label}: ${JSON.stringify(r.answers?.[f.id] ?? '')}`)
          .join(' | ');
        return `Response ${i + 1}: ${answers}`;
      })
      .join('\n');

    context += `

CURRENT FORM CONTEXT:
- Title: ${form.title}
- Description: ${form.description || '(none)'}
- Response count: ${form.responseCount || 0}
- Storage mode: ${form.settings?.storageMode === 'sheet' ? 'Google Sheet only' : 'Firestore'}
- Accepting responses: ${form.settings?.acceptResponses !== false ? 'yes' : 'no'}
- Require sign-in: ${form.settings?.requireSignin ? 'yes' : 'no'}
- Captcha: ${form.settings?.captcha ? 'yes' : 'no'}

FIELDS:
${fieldsSummary || '(no fields)'}

RECENT RESPONSES (newest first, up to 10):
${responseSummary || '(no responses yet)'}

Answer the user's questions about THIS specific form using the context above.`;
  } else {
    context += ` The user is on their dashboard. They can ask about any of their forms, how the app works, or general questions. If they mention a specific form by name, do your best to help based on what they say.`;
  }

  let reply;
  try {
    reply = await ollamaChat([
      { role: 'system', content: context },
      { role: 'user', content: message },
    ]);
  } catch (e) {
    console.error('[ai chat] ollama error:', e.message);
    throw new ApiError(502, `AI service error: ${e.message}`);
  }

  return NextResponse.json({ reply: reply.trim() || 'I could not generate a response. Please try again.' });
});