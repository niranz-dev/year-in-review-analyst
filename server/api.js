/** The JSON API: sign-in, and one POST route for each task, with the checks every call must pass. */
import { RequestError } from './validate.js';

const MAX_BODY_BYTES = 4 * 1024 * 1024;

const json = (status, body, headers = {}) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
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

async function admit(request, { isAllowed }) {
  if (request.method !== 'POST') throw new RequestError(405, 'Use POST.');
  // Browsers label cross-site calls, so another website cannot spend this app's Gemini credit.
  if (request.headers.get('sec-fetch-site') === 'cross-site') throw new RequestError(403, 'Cross-site requests are not allowed.');
  const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!await isAllowed(address)) throw new RequestError(429, 'That is a lot of requests. Please wait a few minutes and try again.');
}

async function signIn(request, context) {
  await admit(request, context);
  const cookie = await context.sessions.start(await readJson(request));
  if (!cookie) throw new RequestError(401, 'That username or password is not right.');
  return json(200, {}, { 'Set-Cookie': cookie });
}

async function signOut(request, context) {
  await admit(request, context);
  return json(200, {}, { 'Set-Cookie': context.sessions.end() });
}

async function runTask(request, name, context) {
  const { tasksFor, sessions } = context;
  if (!Object.hasOwn(tasksFor(), name)) throw new RequestError(404, 'Not found.');
  await admit(request, context);
  if (!await sessions.isValid(request)) throw new RequestError(401, 'Please sign in first.');
  const body = await readJson(request);
  let answeredBy;
  const tasks = tasksFor(body.model, (model) => { answeredBy = model; });
  return { ...await tasks[name](body), answeredBy };
}

export async function handleApi(request, context) {
  const name = new URL(request.url).pathname.replace(/^\/api\//, '');
  try {
    if (name === 'status') return json(200, await context.status());
    if (name === 'login') return await signIn(request, context);
    if (name === 'logout') return await signOut(request, context);
    return json(200, await runTask(request, name, context));
  } catch (err) {
    if (err instanceof RequestError) return json(err.status, { error: err.message });
    // Log the reason only. Entries and answers are personal and never reach the logs.
    console.error(`${name} failed: ${err.message}`);
    return json(502, { error: 'Gemini could not answer just now. Please try again.' });
  }
}
