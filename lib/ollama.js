// lib/ollama.js (SERVER ONLY — API key browser me nahi jani chahiye)
//
// Multi-provider AI client (file ka naam purana hai, par kaam sab providers ke saath karta hai).
//
// Set AI_PROVIDER in .env.local to one of:
//   groq         -> https://console.groq.com/keys           (recommended, fast + free)
//   gemini       -> https://aistudio.google.com/apikey
//   openrouter   -> https://openrouter.ai/keys
//   ollama-local -> https://ollama.com/download             (100% free, runs on your PC)
//   ollama       -> Ollama Cloud (legacy)

const PROVIDER = (process.env.AI_PROVIDER || 'groq').toLowerCase();

/* ================================================================
 * PUBLIC API (same names as before, so no other file needs changes)
 * ================================================================ */

/**
 * Non-streaming chat.
 * @param {Array<{role:'system'|'user'|'assistant', content:string}>} messages
 * @param {{ json?: boolean, signal?: AbortSignal }} opts
 * @returns {Promise<string>}
 */
export async function ollamaChat(messages, { json = false, signal } = {}) {
  switch (PROVIDER) {
    case 'groq':
      return groqChat(messages, { json, signal });
    case 'gemini':
      return geminiChat(messages, { json, signal });
    case 'openrouter':
      return openrouterChat(messages, { json, signal });
    case 'ollama-local':
      return localOllamaChat(messages, { json, signal });
    case 'ollama':
    case 'ollama-cloud':
      return ollamaCloudChat(messages, { json, signal });
    default:
      throw new Error(
        `Unknown AI_PROVIDER: "${PROVIDER}". Use one of: groq, gemini, openrouter, ollama-local, ollama.`
      );
  }
}

/**
 * Streaming chat. Calls onChunk(text) for each token chunk.
 * NOTE: Only local Ollama + Ollama Cloud stream natively here.
 * For Groq/Gemini/OpenRouter we currently fall back to non-streaming
 * (call onChunk once with the full reply). This keeps behaviour safe.
 */
export async function ollamaChatStream(messages, onChunk, { signal } = {}) {
  if (PROVIDER === 'ollama-local') {
    return localOllamaChatStream(messages, onChunk, { signal });
  }
  if (PROVIDER === 'ollama' || PROVIDER === 'ollama-cloud') {
    return ollamaCloudChatStream(messages, onChunk, { signal });
  }

  // Fallback: use non-streaming and emit one big chunk
  const full = await ollamaChat(messages, { signal });
  if (onChunk) onChunk(full);
  return full;
}

/* ================================================================
 * GROQ — OpenAI-compatible. https://console.groq.com/docs/api
 * ================================================================ */
async function groqChat(messages, { json, signal }) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is not set in .env.local');

  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const base = process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1';
  const isReasoningModel = /gpt-oss|qwen|deepseek-r1/i.test(model);

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.6,
      max_tokens: 4096,
      ...(json && isReasoningModel ? { reasoning_effort: 'low' } : {}),
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`Groq error ${res.status}: ${err.slice(0, 300)}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

/* ================================================================
 * GEMINI — https://ai.google.dev/gemini-api/docs
 * ================================================================ */
async function geminiChat(messages, { json, signal }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set in .env.local');

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  const system = messages.find((m) => m.role === 'system')?.content;
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const body = {
    contents,
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    generationConfig: {
      temperature: 0.6,
      maxOutputTokens: 2048,
      ...(json ? { responseMimeType: 'application/json' } : {}),
    },
  };

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    }
  );

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`Gemini error ${res.status}: ${err.slice(0, 300)}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
}

/* ================================================================
 * OPENROUTER — OpenAI-compatible. https://openrouter.ai/docs
 * ================================================================ */
async function openrouterChat(messages, { json, signal }) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY is not set in .env.local');

  const model = process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free';

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      'X-Title': 'Softmax Forms',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.6,
      max_tokens: 2048,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`OpenRouter error ${res.status}: ${err.slice(0, 300)}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

/* ================================================================
 * LOCAL OLLAMA — 100% free, runs on your PC.
 * Install: https://ollama.com/download
 * ================================================================ */
async function localOllamaChat(messages, { json, signal }) {
  const base = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const model = process.env.OLLAMA_MODEL || 'llama3.2';

  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      options: { temperature: 0.6 },
      ...(json ? { format: 'json' } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`Ollama local error ${res.status}: ${err.slice(0, 300)}`);
  }

  const data = await res.json();
  return data.message?.content || '';
}

async function localOllamaChatStream(messages, onChunk, { signal } = {}) {
  const base = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
  const model = process.env.OLLAMA_MODEL || 'llama3.2';

  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      options: { temperature: 0.6 },
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const err = await res.text().catch(() => '');
    throw new Error(`Ollama local error ${res.status}: ${err.slice(0, 300)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const json = JSON.parse(line);
        const content = json.message?.content;
        if (content) {
          full += content;
          onChunk?.(content);
        }
        if (json.done) return full;
      } catch {
        /* ignore */
      }
    }
  }
  return full;
}

/* ================================================================
 * OLLAMA CLOUD — legacy (paid / limited). Kept for compatibility.
 * ================================================================ */
async function ollamaCloudChat(messages, { json, signal }) {
  const base = process.env.OLLAMA_BASE_URL || 'https://ollama.com/api';
  const key = process.env.OLLAMA_API_KEY;
  const model = process.env.OLLAMA_MODEL || 'gpt-oss:120b';
  if (!key) throw new Error('OLLAMA_API_KEY is not set in .env.local');

  const res = await fetch(`${base}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      ...(json ? { format: 'json' } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`Ollama Cloud error ${res.status}: ${err.slice(0, 300)}`);
  }
  const data = await res.json();
  return data.message?.content || '';
}

async function ollamaCloudChatStream(messages, onChunk, { signal } = {}) {
  const base = process.env.OLLAMA_BASE_URL || 'https://ollama.com/api';
  const key = process.env.OLLAMA_API_KEY;
  const model = process.env.OLLAMA_MODEL || 'gpt-oss:120b';
  if (!key) throw new Error('OLLAMA_API_KEY is not set');

  const res = await fetch(`${base}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const err = await res.text().catch(() => '');
    throw new Error(`Ollama Cloud error ${res.status}: ${err.slice(0, 300)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const json = JSON.parse(line);
        const content = json.message?.content;
        if (content) {
          full += content;
          onChunk?.(content);
        }
        if (json.done) return full;
      } catch {
        /* ignore */
      }
    }
  }
  return full;
}










// // lib/ollama.js (SERVER ONLY — API key browser me nahi jani chahiye)

// const BASE_URL = process.env.OLLAMA_BASE_URL || 'https://ollama.com/api';
// const API_KEY = process.env.OLLAMA_API_KEY;
// const MODEL = process.env.OLLAMA_MODEL || 'gpt-oss:120b';

// /**
//  * Send a chat request to Ollama Cloud.
//  * Returns the assistant's text content.
//  */
// export async function ollamaChat(messages, { json = false, signal } = {}) {
//   if (!API_KEY) throw new Error('OLLAMA_API_KEY is not set in .env.local');

//   const res = await fetch(`${BASE_URL}/chat`, {
//     method: 'POST',
//     headers: {
//       'Content-Type': 'application/json',
//       Authorization: `Bearer ${API_KEY}`,
//     },
//     body: JSON.stringify({
//       model: MODEL,
//       messages,
//       stream: false,
//       ...(json ? { format: 'json' } : {}),
//     }),
//     signal,
//   });

//   if (!res.ok) {
//     const err = await res.text().catch(() => '');
//     throw new Error(`Ollama API error ${res.status}: ${err.slice(0, 200)}`);
//   }

//   const data = await res.json();
//   return data.message?.content || '';
// }

// /**
//  * Streaming chat for the AI assistant.
//  * Calls onChunk(text) as tokens arrive.
//  */
// export async function ollamaChatStream(messages, onChunk, { signal } = {}) {
//   if (!API_KEY) throw new Error('OLLAMA_API_KEY is not set');

//   const res = await fetch(`${BASE_URL}/chat`, {
//     method: 'POST',
//     headers: {
//       'Content-Type': 'application/json',
//       Authorization: `Bearer ${API_KEY}`,
//     },
//     body: JSON.stringify({
//       model: MODEL,
//       messages,
//       stream: true,
//     }),
//     signal,
//   });

//   if (!res.ok || !res.body) {
//     const err = await res.text().catch(() => '');
//     throw new Error(`Ollama API error ${res.status}: ${err.slice(0, 200)}`);
//   }

//   const reader = res.body.getReader();
//   const decoder = new TextDecoder();
//   let buffer = '';
//   let full = '';

//   while (true) {
//     const { done, value } = await reader.read();
//     if (done) break;

//     buffer += decoder.decode(value, { stream: true });
//     const lines = buffer.split('\n');
//     buffer = lines.pop() || '';

//     for (const line of lines) {
//       if (!line.trim()) continue;
//       try {
//         const json = JSON.parse(line);
//         const content = json.message?.content;
//         if (content) {
//           full += content;
//           onChunk?.(content);
//         }
//         if (json.done) return full;
//       } catch {
//         /* ignore malformed lines */
//       }
//     }
//   }
//   return full;
// }