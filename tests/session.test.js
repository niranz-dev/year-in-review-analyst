import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleApi } from '../server/api.js';
import { createSessions } from '../server/session.js';

const ACCOUNT = { username: 'judge', password: 'open sesame', secret: 'a test key that is long enough to use' };
const DAY = 24 * 60 * 60 * 1000;

const sessions = createSessions(ACCOUNT);
const withCookie = (cookie) => new Request('https://app.test/api/ask', { headers: { Cookie: cookie } });
const signIn = async (from = sessions, password = ACCOUNT.password) => (await from.start({ ...ACCOUNT, password })).split(';')[0];

test('the right login gets a cookie that page scripts cannot read and the server accepts', async () => {
  const cookie = await sessions.start({ username: ' Judge ', password: 'open sesame' });
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(cookie.includes(flag));
  assert.equal(await sessions.isValid(withCookie(`theme=light; ${cookie.split(';')[0]}`)), true);
});

test('a wrong or missing login gets nothing', async () => {
  for (const login of [{}, { username: 'judge' }, { username: 'judge', password: 'Open Sesame' }, { username: 'x', password: 'open sesame' }]) {
    assert.equal(await sessions.start(login), null);
  }
});

test('a missing, edited, expired or foreign cookie is refused', async () => {
  const cookie = await signIn();
  const laterExpiry = cookie.replace(/=(\d)/, (_, digit) => `=${Number(digit) + 1}`);
  const otherServer = await signIn(createSessions({ ...ACCOUNT, secret: 'another test key that is also long enough' }));
  const oldPassword = await signIn(createSessions({ ...ACCOUNT, password: 'the one before' }), 'the one before');
  for (const bad of ['', 'yearlens_session=1.ff', laterExpiry, otherServer, oldPassword]) {
    assert.equal(await sessions.isValid(withCookie(bad)), false, bad);
  }
  const nextWeek = createSessions(ACCOUNT, () => Date.now() + 8 * DAY);
  assert.equal(await nextWeek.isValid(withCookie(cookie)), false);
});

test('a server without a full login set up refuses to start', () => {
  assert.throws(() => createSessions({ ...ACCOUNT, password: '' }), /LOGIN_PASSWORD/);
  assert.throws(() => createSessions({ ...ACCOUNT, secret: 'short' }), /at least 32/);
});

test('the API signs in, runs tasks only for signed-in visitors, and signs out', async () => {
  const context = { sessions, taskNames: ['echo'], isAllowed: async () => true, tasksFor: () => ({ echo: async () => ({ ok: true }) }) };
  const post = (name, body, cookie = '') => handleApi(new Request(`https://app.test/api/${name}`, {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Cookie: cookie },
  }), context);

  assert.equal((await post('login', { username: 'judge', password: 'guess' })).status, 401);
  const accepted = await post('login', ACCOUNT);
  const cookie = accepted.headers.get('set-cookie').split(';')[0];
  assert.deepEqual([accepted.status, (await post('echo', {})).status, (await post('echo', {}, cookie)).status], [200, 401, 200]);
  assert.match((await post('logout', {}, cookie)).headers.get('set-cookie'), /Max-Age=0/);
});
