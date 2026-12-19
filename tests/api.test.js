import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { handleApi } from '../server/api.js';
import { createGemini } from '../server/gemini.js';
import { RequestError } from '../server/validate.js';

const context = {
  model: 'google/gemini-test',
  limiter: { limit: async ({ key }) => ({ success: key !== 'busy' }) },
  tasks: {
    echo: async (body) => body,
    refuse: async () => { throw new RequestError(400, 'Clear reason'); },
    crash: async () => { throw new Error('secret internal detail'); },
  },
};

const call = (path, init) => handleApi(new Request(`https://app.test${path}`, init), context);
const post = (path, body = '{}', headers = {}) => call(path, {
  method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers },
});

describe('API', () => {
  test('returns the result as JSON that is never cached', async () => {
    const res = await post('/api/echo', '{"a":1}');
    assert.deepEqual(await res.json(), { a: 1 });
    assert.equal(res.headers.get('cache-control'), 'no-store');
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
  const reply = (body, status = 200) => async () => Response.json(body, { status });
  const prompt = { system: 's', user: 'u' };

  test('asks for structured output and reads it', async () => {
    let sent;
    const generate = createGemini('key', async (_, init) => {
      sent = JSON.parse(init.body);
      return Response.json({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }] });
    });
    assert.deepEqual(await generate(prompt, { type: 'object' }), { ok: true });
    assert.equal(sent.response_format.type, 'json_schema');
    assert.ok(sent.models.every((model) => model.startsWith('google/gemini')));
  });

  test('a failed or cut-off answer is an error, never a substitute', async () => {
    await assert.rejects(createGemini('key', reply({}, 402))(prompt), /402/);
    await assert.rejects(createGemini('key', reply({ choices: [] }))(prompt), /incomplete/);
    const cutOff = { choices: [{ message: { content: '{"a":' }, finish_reason: 'length' }] };
    await assert.rejects(createGemini('key', reply(cutOff))(prompt, {}), /incomplete/);
  });
});
