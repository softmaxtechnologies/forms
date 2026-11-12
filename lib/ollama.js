// lib/ollama.js (SERVER ONLY — API key browser me nahi jani chahiye)

const BASE_URL = process.env.OLLAMA_BASE_URL || 'https://ollama.com/api';
const API_KEY = process.env.OLLAMA_API_KEY;
const MODEL = process.env.OLLAMA_MODEL || 'gpt-oss:120b';

/**
 * Send a chat request to Ollama Cloud.
 * Returns the assistant's text content.
 */
export async function ollamaChat(messages, { json = false, signal } = {}) {
  if (!API_KEY) throw new Error('OLLAMA_API_KEY is not set in .env.local');

  const res = await fetch(`${BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      stream: false,
      ...(json ? { format: 'json' } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(`Ollama API error ${res.status}: ${err.slice(0, 200)}`);
  }

  const data = await res.json();
  return data.message?.content || '';
}

/**
 * Streaming chat for the AI assistant.
 * Calls onChunk(text) as tokens arrive.
 */
export async function ollamaChatStream(messages, onChunk, { signal } = {}) {
  if (!API_KEY) throw new Error('OLLAMA_API_KEY is not set');

  const res = await fetch(`${BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      stream: true,
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const err = await res.text().catch(() => '');
    throw new Error(`Ollama API error ${res.status}: ${err.slice(0, 200)}`);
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
        /* ignore malformed lines */
      }
    }
  }
  return full;
}