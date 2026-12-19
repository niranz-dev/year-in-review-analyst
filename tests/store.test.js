import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { activeSession, addEntries, clearSession, getState, openSession, restore, set, togglePrivate } from '../public/js/store.js';

const raw = (date) => ({ date, source: 's', text: 't', private: false });

beforeEach(() => { clearSession('demo'); clearSession('own'); openSession('demo'); });

test('ids keep counting up, so existing citations stay correct', () => {
  addEntries([raw('2026-05-01')]);
  addEntries([raw('2026-01-01')]);
  assert.deepEqual(getState().entries.map((e) => [e.id, e.date]), [['e002', '2026-01-01'], ['e001', '2026-05-01']]);
});

test('the demo and the user\'s own data never mix, and switching keeps both', () => {
  addEntries([raw('2026-01-01'), raw('2026-02-01')]);
  set({ story: 'about the demo' });
  openSession('own');
  addEntries([raw('2026-03-01')]);
  assert.deepEqual([getState().entries.length, getState().story], [1, '']);
  openSession('demo');
  assert.deepEqual([getState().entries.length, getState().story], [2, 'about the demo']);
});

test('adding the same file twice changes nothing', () => {
  const file = [raw('2026-01-01'), raw('2026-02-01')];
  assert.equal(addEntries(file), 2);
  set({ insights: [{ evidenceIds: ['e001'] }] });
  assert.equal(addEntries(file), 0);
  assert.deepEqual([getState().entries.length, getState().insights.length], [2, 1]);
});

test('new entries clear results that were worked out without them, but keep the conversation', () => {
  addEntries([raw('2026-01-01')]);
  set({ insights: [{ evidenceIds: ['e001'] }], plan: {}, story: 'old', chat: [{ role: 'user', text: 'hi' }] });
  addEntries([raw('2026-05-01')]);
  const { insights, plan, story, chat } = getState();
  assert.deepEqual([insights.length, plan, story, chat.length], [0, null, '', 1]);
});

test('marking an entry private discards a story that may quote it', () => {
  addEntries([raw('2026-01-01')]);
  set({ story: 'quotes e001' });
  togglePrivate('e001');
  assert.equal(getState().entries[0].private, true);
  assert.equal(getState().story, '');
});

test('a saved visit is restored, and an empty "own" session falls back to the demo', () => {
  restore({ active: 'own', sessions: { demo: { entries: [{ id: 'e001' }] }, own: { entries: [] } } });
  assert.deepEqual([activeSession(), getState().entries.length, getState().chat], ['demo', 1, []]);
});
