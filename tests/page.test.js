import assert from 'node:assert/strict';
import { glob, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { STOPS } from '../public/js/ui/tour.js';

const root = new URL('../public/', import.meta.url);
const page = await readFile(new URL('index.html', root), 'utf8');

test('every stop on the tour points at a control that exists', () => {
  for (const { at } of STOPS) assert.ok(page.includes(`id="${at.slice(1)}"`), at);
});

test('every module is fetched up front, so none waits for another to ask for it', async () => {
  const modules = [];
  for await (const file of glob('{js,shared}/**/*.js', { cwd: root })) modules.push(file);
  const preloaded = [...page.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(([, href]) => href);
  assert.deepEqual(preloaded.toSorted(), modules.filter((file) => !['js/app.js', 'js/gate.js'].includes(file)).toSorted());
});
