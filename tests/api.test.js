import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { handleApi } from '../server/api.js';
import { createGemini, isConnected, MODELS } from '../server/gemini.js';
import { RequestError } from '../server/validate.js';

const context = {
  taskNames: ['echo', 'refuse', 'crash'],
  status: async () => ({ connected: true, models: [] }),
  isAllowed: async (address) => address !== 'busy',
  sessions: { isValid: async (request) => request.headers.get('cookie') !== 'signed out' },
  tasksFor: (choice, onAnswer) => ({
    echo: async (body) => { onAnswer(`answered by ${choice}`); return body; },
    refuse: async () => { throw new RequestError(400, 'Clear reason'); },
    crash: async () => { throw new Error('secret internal detail'); },
  }),
};

const call = (path, init) => handleApi(new Request(`https://app.test${path}`, init), context);
const post = (path, body = '{}', headers = {}) => call(path, {
  method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers },
});

describe('API', () => {
  test('returns the result as JSON that is never cached', async () => {
    const res = await post('/api/echo', '{"a":1}');
    assert.equal((await res.json()).a, 1);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });

  test('uses the model the visitor chose and says which one answered', async () => {
    const res = await post('/api/echo', '{"model":"google/gemini-3.8-flash"}');
    assert.equal((await res.json()).answeredBy, 'answered by google/gemini-3.8-flash');
  });

  test('explains a refused request but hides internal errors', async () => {
    assert.deepEqual(await (await post('/api/refuse')).json(), { error: 'Clear reason' });
    const crash = await post('/api/crash');
    assert.equal(crash.status, 502);
    assert.doesNotMatch(await crash.text(), /secret internal detail/);
  });

  const refusals = {
    'an unknown task': [() => post('/api/nothing'), 404],
    'an inherited property name': [() => post('/api/constructor'), 404],
    'the wrong method': [() => call('/api/echo'), 405],
    'a call from another website': [() => post('/api/echo', '{}', { 'Sec-Fetch-Site': 'cross-site' }), 403],
    'a call from a sister site': [() => post('/api/echo', '{}', { 'Sec-Fetch-Site': 'same-site' }), 403],
    'a visitor who has not signed in': [() => post('/api/echo', '{}', { Cookie: 'signed out' }), 401],
    'a visitor over the rate limit': [() => post('/api/echo', '{}', { 'CF-Connecting-IP': 'busy' }), 429],
    'a body that is not JSON': [() => post('/api/echo', 'x', { 'Content-Type': 'text/plain' }), 415],
    'broken JSON': [() => post('/api/echo', '{oops'), 400],
    'a body that is too large': [() => post('/api/echo', JSON.stringify('x'.repeat(4.2e6))), 413],
  };
  for (const [name, [send, status]] of Object.entries(refusals)) {
    test(`refuses ${name}`, async () => assert.equal((await send()).status, status));
  }
});

describe('Gemini client', () => {
  const prompt = { system: 's', user: 'u' };
  const answer = (content, extra = {}) => ({ choices: [{ message: { content }, finish_reason: 'stop', ...extra }], model: MODELS[0].id });

  /** A stand-in for OpenRouter that gives each reply in turn and keeps what it was sent. */
  function openRouter(...replies) {
    const sent = [];
    const send = async (_, init) => {
      sent.push(init.body && JSON.parse(init.body));
      const { status = 200, ...body } = replies[Math.min(sent.length, replies.length) - 1];
      return Response.json(body, { status });
    };
    return { sent, send };
  }

  test('asks for structured output and reads it', async () => {
    const { sent, send } = openRouter(answer('{"ok":true}'));
    assert.deepEqual(await createGemini('key', { send })(prompt, { type: 'object' }), { ok: true });
    assert.equal(sent[0].response_format.type, 'json_schema');
  });

  test('puts the chosen model first, ignores unknown ones, and reports who answered', async () => {
    const { sent, send } = openRouter(answer('hi'));
    const names = [];
    await createGemini('key', { choice: MODELS[1].id, send, onAnswer: (name) => names.push(name) })(prompt);
    await createGemini('key', { choice: 'someone/else', send })(prompt);
    assert.deepEqual([sent[0].models[0], sent[1].models[0]], [MODELS[1].id, MODELS[0].id]);
    assert.deepEqual(names, [MODELS[0].name]);
  });

  test('an empty answer is tried once more with the other models', async () => {
    const { sent, send } = openRouter(answer(null), answer('second try'));
    assert.equal(await createGemini('key', { send })(prompt), 'second try');
    assert.ok(!sent[1].models.includes(sent[0].models[0]));
  });

  test('a failed or cut-off answer is an error, never a substitute', async () => {
    await assert.rejects(createGemini('key', { send: openRouter({ status: 402 }).send })(prompt), /402/);
    await assert.rejects(createGemini('key', { send: openRouter({ choices: [] }).send })(prompt), /incomplete/);
    await assert.rejects(createGemini('key', { send: openRouter(answer('{"a":', { finish_reason: 'length' })).send })(prompt, {}), /incomplete/);
  });

  test('is only "connected" when the key is accepted and has credit left', async () => {
    const check = (reply) => isConnected('key', openRouter(reply).send);
    assert.equal(await check({ data: { limit_remaining: 4.2 } }), true);
    assert.equal(await check({ data: { limit_remaining: null } }), true);
    assert.equal(await check({ data: { limit_remaining: 0 } }), false);
    assert.equal(await check({ status: 401 }), false);
  });
});
