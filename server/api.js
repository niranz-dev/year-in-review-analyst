/** The JSON API: one POST route for each task, with the checks every request must pass first. */
import { RequestError } from './validate.js';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

const json = (status, body) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

async function readJson(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new RequestError(415, 'Send JSON.');
  const tooLarge = new RequestError(413, 'That is too much data for one request.');
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw tooLarge;
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) throw tooLarge;
  try {
    return JSON.parse(new TextDecoder().decode(body)) ?? {};
  } catch {
    throw new RequestError(400, 'That request is not valid JSON.');
  }
}

async function runTask(request, name, { tasksFor, isAllowed }) {
  if (!Object.hasOwn(tasksFor(), name)) throw new RequestError(404, 'Not found.');
  if (request.method !== 'POST') throw new RequestError(405, 'Use POST.');
  // Browsers label cross-site calls, so another website cannot spend this app's Gemini credit.
  if (request.headers.get('sec-fetch-site') === 'cross-site') throw new RequestError(403, 'Cross-site requests are not allowed.');
  const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!await isAllowed(address)) throw new RequestError(429, 'That is a lot of requests. Please wait a few minutes and try again.');
  const body = await readJson(request);
  let answeredBy;
  const tasks = tasksFor(body.model, (model) => { answeredBy = model; });
  return { ...await tasks[name](body), answeredBy };
}

export async function handleApi(request, context) {
  const name = new URL(request.url).pathname.replace(/^\/api\//, '');
  try {
    if (name === 'status') return json(200, await context.status());
    return json(200, await runTask(request, name, context));
  } catch (err) {
    if (err instanceof RequestError) return json(err.status, { error: err.message });
    // Log the reason only. Entries and answers are personal and never reach the logs.
    console.error(`${name} failed: ${err.message}`);
    return json(502, { error: 'Gemini could not answer just now. Please try again.' });
  }
}
