import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { analyse, draftPlan, writeStory } from '../public/js/actions.js';
import { addEntries, clearSession, getState, openSession, togglePrivate } from '../public/js/store.js';

const realFetch = globalThis.fetch;
let sent;

/** Stand in for the server. `during` runs while the request is in flight. */
function serverReplies(body, during = () => {}) {
  globalThis.fetch = async (_, init) => {
    sent = JSON.parse(init.body);
    during();
    return Response.json(body);
  };
}

const raw = (text, isPrivate = false) => ({ date: '2026-01-01', source: 's', text, private: isPrivate });

const ANALYSIS = { insights: [{ id: 'i1', evidenceIds: ['e001'] }], energy: [], rejected: 0 };

beforeEach(() => {
  clearSession('own');
  clearSession('demo');
  openSession('demo');
  addEntries([raw('open'), raw('secret', true)]);
});
afterEach(() => { globalThis.fetch = realFetch; });

test('private entries never leave the browser when the story is written', async () => {
  serverReplies({ story: 'My year' });
  await writeStory();
  assert.deepEqual(sent.entries.map((e) => e.text), ['open']);
  assert.equal(getState().story, 'My year');
});

test('a story is thrown away if an entry becomes private while it is being written', async () => {
  serverReplies({ story: 'quotes open' }, () => togglePrivate('e001'));
  await assert.rejects(writeStory(), /entries changed/);
  assert.equal(getState().story, '');
});

test('results for an old timeline are not attached to a new one', async () => {
  serverReplies(ANALYSIS, () => addEntries([raw('new')]));
  await assert.rejects(analyse(), /entries changed/);
  assert.deepEqual(getState().insights, []);
});

test('a result lands in the session it was asked for, even after switching', async () => {
  serverReplies(ANALYSIS, () => openSession('own'));
  await analyse();
  assert.deepEqual([getState('demo').insights.length, getState('own').insights.length], [1, 0]);
});

test('asking for a plan first runs one analysis, however many tabs want it', async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    return Response.json(url.endsWith('plan') ? { goals: [], notDoing: [] } : ANALYSIS);
  };
  await Promise.all([analyse(), draftPlan()]);
  assert.deepEqual(calls, ['/api/analyse', '/api/plan']);
});
