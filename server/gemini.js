/**
 * Gemini, reached through OpenRouter. The key is a Cloudflare secret: it never reaches the
 * browser or the repository. If no model answers, the error goes back to the user as an
 * error. Nothing is ever substituted for a real answer.
 */
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const TIMEOUT_MS = 90_000;

/**
 * OpenRouter moves to the next model when one is unavailable. In side-by-side runs on a full
 * year, 3.6 answered in about 7 seconds and 3.8 in about 15, with equally specific results.
 */
export const MODELS = ['google/gemini-3.6-flash', 'google/gemini-3.8-flash'];

export function createGemini(apiKey, send = fetch) {
  return async function generate({ system, user }, schema = null) {
    const res = await send(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        models: MODELS,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        // Thinking counts towards this limit; a tight one would cut the JSON off mid-object.
        max_tokens: 20_000,
        reasoning: { effort: 'low' },
        // Only use hosts that do not keep or train on what people send.
        provider: { data_collection: 'deny' },
        ...(schema && { response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } } }),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`OpenRouter returned ${res.status}`);

    const [choice] = (await res.json()).choices ?? [];
    const text = choice?.message?.content;
    if (!text || choice.finish_reason === 'length') throw new Error(`incomplete answer (${choice?.finish_reason ?? 'empty'})`);
    return schema ? JSON.parse(text) : text;
  };
}
