import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counting } from '../public/js/ui/motion.js';

test('the number moves and the words around it stay', () => {
  assert.equal(counting('1,240 hours')(0.5), '620 hours');
  assert.equal(counting('33%')(0), '0%');
  assert.equal(counting('−4')(0.5), '−2');
});

test('a number ends exactly as it is written on the page', () => {
  for (const text of ['69', '12 months', '9.5 hours', '1,24,500', '1000 entries', '+3']) assert.equal(counting(text)(1), text);
});

test('text without a number is left alone', () => {
  assert.equal(counting('–')(0.3), '–');
  assert.equal(counting('Ready to share')(0.3), 'Ready to share');
});
