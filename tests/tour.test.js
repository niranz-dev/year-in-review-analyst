import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { STOPS } from '../public/js/ui/tour.js';

test('every stop on the tour points at a control that exists', async () => {
  const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const { at } of STOPS) assert.ok(page.includes(`id="${at.slice(1)}"`), at);
});
