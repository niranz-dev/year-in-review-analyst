/** Thin Gemini client: timeout, model fallback, no logging of the key or of entry text. */
import { API_BASE, MODEL_CANDIDATES, LIMITS } from './config.js';
import { getState, set } from './store.js';

class GeminiError extends Error {}

async function callOnce(model, apiKey, prompt, schema, signal) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      // Thinking tokens count against this cap; a tight one truncates the JSON mid-object.
      maxOutputTokens: 32_768,
      ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}),
    },
  };
  const res = await fetch(`${API_BASE}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    // Surface the status only - response bodies can echo request content.
    throw new GeminiError(`${model} returned ${res.status}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  if (!text) throw new GeminiError('Empty response');
  return text;
}

/**
 * Run a prompt against the first reachable model in MODEL_CANDIDATES.
 * On total failure it throws: the caller surfaces the error rather than
 * substituting a canned answer.
 */
export async function generate(prompt, schema = null) {
  const { apiKey, model } = getState();
  if (!apiKey) throw new GeminiError('No API key');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.requestTimeoutMs);
  const order = model ? [model, ...MODEL_CANDIDATES.filter((m) => m !== model)] : MODEL_CANDIDATES;

  try {
    let last;
    for (const candidate of order) {
      try {
        const text = await callOnce(candidate, apiKey, prompt, schema, controller.signal);
        if (candidate !== model) set({ model: candidate });
        return schema ? safeJson(text) : text;
      } catch (err) {
        if (err.name === 'AbortError') throw new GeminiError('Request timed out');
        last = err;
      }
    }
    throw last ?? new GeminiError('All models failed');
  } finally {
    clearTimeout(timer);
  }
}

/** Models occasionally wrap JSON in prose or a fence; recover rather than fail the flow. */
export function safeJson(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch { /* fall through */ } }
  const start = text.search(/[[{]/);
  const end = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}'));
  if (start >= 0 && end > start) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch { /* fall through */ }
  }
  throw new GeminiError('Could not read the model response as JSON');
}

/** One cheap call to confirm the key works. Returns the model reached, or throws why not. */
export async function verifyKey(apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    let last;
    for (const m of MODEL_CANDIDATES) {
      try {
        await callOnce(m, apiKey, 'Reply with the single word: ok', null, controller.signal);
        return m;
      } catch (err) {
        if (err.name === 'AbortError') throw new GeminiError('Request timed out');
        last = err;
      }
    }
    throw last;
  } finally { clearTimeout(timer); }
}
