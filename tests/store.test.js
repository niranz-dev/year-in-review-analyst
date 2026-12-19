import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { addEntries, getState, reset, set, togglePrivate } from '../public/js/store.js';

const raw = (date) => ({ date, source: 's', text: 't', private: false });

beforeEach(reset);

test('ids keep counting up, so existing citations stay correct', () => {
  addEntries([raw('2026-05-01')]);
  addEntries([raw('2026-01-01')]);
  assert.deepEqual(getState().entries.map((e) => [e.id, e.date]), [['e002', '2026-01-01'], ['e001', '2026-05-01']]);
});

test('real entries replace the sample and everything drawn from it', () => {
  addEntries([raw('2026-01-01'), raw('2026-02-01')], { sample: true });
  set({ insights: [{ evidenceIds: ['e002'] }], story: 'about the sample' });
  addEntries([raw('2026-03-01')]);
  const { entries, insights, story, sample } = getState();
  assert.deepEqual([entries.length, insights.length, story, sample], [1, 0, '', false]);
});

test('marking an entry private discards a story that may quote it', () => {
  addEntries([raw('2026-01-01')]);
  set({ story: 'quotes e001' });
  togglePrivate('e001');
  assert.equal(getState().entries[0].private, true);
  assert.equal(getState().story, '');
});
