import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitEvidence, verifyInsight } from '../public/shared/evidence.js';
import { entry, insight } from './helpers.js';

const entries = [entry(1), entry(2), entry(3)];

test('a conclusion with no real evidence is rejected', () => {
  assert.equal(verifyInsight(insight(['e999']), entries), null);
  assert.equal(verifyInsight(insight([]), entries), null);
});

test('an invented citation is removed, lowers confidence and is admitted', () => {
  const checked = verifyInsight(insight(['e001', 'e002', 'e999']), entries);
  assert.deepEqual(checked.evidenceIds, ['e001', 'e002']);
  assert.equal(checked.confidence, 'medium');
  assert.match(checked.thinEvidence, /could not be found/);
});

test('one entry is never enough for high confidence, even if cited twice', () => {
  const checked = verifyInsight(insight(['e001', 'e001']), entries);
  assert.equal(checked.confidence, 'medium');
  assert.match(checked.thinEvidence, /single entry/);
});

test('any conclusion short of high confidence says why', () => {
  const reason = (ids) => verifyInsight(insight(ids, { confidence: 'medium' }), [...entries, entry(4)]).thinEvidence;
  assert.match(reason(['e001', 'e002']), /only 2 entries/);
  assert.match(reason(['e001', 'e002', 'e003', 'e004']), /do not settle it/);
});

test('well-supported conclusions pass unchanged', () => {
  const checked = verifyInsight(insight(['e001', 'e002', 'e003']), entries);
  assert.deepEqual([checked.confidence, checked.thinEvidence], ['high', '']);
});

test('answers are split from their evidence line and invented ids are dropped', () => {
  const answer = splitEvidence('**March** was hardest.\n\nEvidence: e001, e001, e999', entries);
  assert.deepEqual(answer, { text: 'March was hardest.', evidenceIds: ['e001'] });
});
