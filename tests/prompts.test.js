import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corpus } from '../server/prompts.js';
import { entry } from './helpers.js';

const year = Array.from({ length: 100 }, (_, i) => entry(i + 1));

test('a year that fits is sent whole', () => {
  const text = corpus(year);
  assert.equal(text.split('\n').length, 100);
  assert.doesNotMatch(text, /\[NOTE\]/);
});

test('a year that is too long is thinned evenly and the model is told', () => {
  const lines = corpus(year, 2000).split('\n');
  const kept = lines.slice(0, -1).map((line) => Number(line.slice(2, 5)));
  assert.equal(kept[0], 1);
  assert.ok(kept.at(-1) > 90, 'the end of the year must still be represented');
  assert.match(lines.at(-1), new RegExp(`${100 - kept.length} entries were left out`));
});
