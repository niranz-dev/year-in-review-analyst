import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDate } from '../public/js/dates.js';

const cases = {
  '2026-03-14 shipped it': '2026-03-14',
  '2026-03-14T09:30:00Z': '2026-03-14',
  '14/03/2026': '2026-03-14',
  '03/14/2026 from a US export': '2026-03-14',
  '14th March 2026': '2026-03-14',
  'Mar 14, 2026': '2026-03-14',
  'September 2026': '2026-09-15',
  '2026-09': '2026-09-15',
};

for (const [text, iso] of Object.entries(cases)) {
  test(`reads "${text}"`, () => assert.equal(findDate(text)?.iso, iso));
}

test('ignores text that only looks like a date', () => {
  for (const text of ['no date here', 'Marketing 2026', '99/99/2026', 'ticket 2026-4471']) {
    assert.equal(findDate(text), null, text);
  }
});
