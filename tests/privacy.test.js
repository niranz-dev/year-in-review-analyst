import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scrub, splitByPrivacy } from '../public/shared/privacy.js';
import { entry, insight } from './helpers.js';

test('one private citation is enough to withhold a conclusion', () => {
  const entries = [entry(1), entry(2), entry(3), entry(4), entry(5, { private: true })];
  const { shareable, withheld } = splitByPrivacy([insight(['e001', 'e002']), insight(['e001', 'e002', 'e003', 'e004', 'e005'])], entries);
  assert.deepEqual([shareable.length, withheld.length], [1, 1]);
});

test('a citation that is missing from the list counts as private', () => {
  assert.equal(splitByPrivacy([insight(['e001', 'e009'])], [entry(1)]).shareable.length, 0);
});

test('emails, phone numbers and amounts are removed from shared text', () => {
  const shared = scrub('Write to a.person@example.com or 9876543210 about the ₹8,400 and Rs. 12,000.');
  assert.equal(shared, 'Write to [email removed] or [number removed] about the [amount removed] and [amount removed].');
});
