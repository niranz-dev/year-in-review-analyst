/**
 * Gemini, reached through OpenRouter. The key is a Cloudflare secret: it never reaches the
 * browser or the repository. If no model answers, the error goes back to the user as an
 * error. Nothing is ever substituted for a real answer.
 */
const API = 'https://openrouter.ai/api/v1';
const TIMEOUT_MS = 90_000;

/** The models people can choose in the header. The first is the default. */
export const MODELS = [
  { id: 'google/gemini-3.6-flash', name: 'Gemini 3.6 Flash', note: 'Recommended. Quick and thorough.' },
  { id: 'google/gemini-3.8-flash', name: 'Gemini 3.8 Flash', note: 'Newest. Takes a little longer.' },
  { id: 'google/gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', note: 'Quickest. Simpler answers.' },
];

const nameOf = (id) => MODELS.find((m) => id.startsWith(m.id))?.name ?? id;

/** The chosen model first, then the others in case it is unavailable. Unknown choices are ignored. */
const orderFor = (choice) => MODELS.map((m) => m.id).sort((a, b) => (b === choice) - (a === choice));

class IncompleteAnswer extends Error {}

/** True when OpenRouter accepts the key and there is credit left to use. */
export async function isConnected(apiKey, send = fetch) {
  const res = await send(`${API}/key`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return false;
  const { data } = await res.json();
  return data.limit_remaining === null || data.limit_remaining > 0;
}

/** `onAnswer` is told the name of the model that really replied, which may be a fallback. */
export function createGemini(apiKey, { choice, onAnswer = () => {}, send = fetch } = {}) {
  async function call(models, { system, user }, schema) {
    const res = await send(`${API}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        models,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        // Thinking counts towards this limit; a tight one would cut the JSON off mid-object.
        max_tokens: 20_000,
        // More thinking took three times as long and did not give better conclusions.
        reasoning: { effort: 'low' },
        // Only use hosts that do not keep or train on what people send.
        provider: { data_collection: 'deny' },
        ...(schema && { response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } } }),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`OpenRouter returned ${res.status}`);

    const { choices: [reply] = [], model } = await res.json();
    const text = reply?.message?.content;
    if (!text || reply.finish_reason === 'length') throw new IncompleteAnswer(`incomplete answer (${reply?.finish_reason ?? 'empty'})`);
    onAnswer(nameOf(model ?? models[0]));
    return schema ? JSON.parse(text) : text;
  }

  return async function generate(prompt, schema = null) {
    const [first, ...others] = orderFor(choice);
    try {
      return await call([first, ...others], prompt, schema);
    } catch (err) {
      // A model occasionally returns nothing. One more try with the others, then give up.
      if (err instanceof IncompleteAnswer) return call(others, prompt, schema);
      throw err;
    }
  };
}
