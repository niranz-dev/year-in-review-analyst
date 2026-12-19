import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { flush, save } from '../public/js/persistence.js';

let written;

beforeEach(() => {
  flush();   // nothing left over from the test before
  written = [];
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { setItem: (_, value) => written.push(JSON.parse(value)), getItem: () => null },
  });
});

test('changes made together are written once, in their final form', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const step of [1, 2, 3]) save({ step });
  assert.deepEqual(written, []);
  t.mock.timers.tick(1000);
  assert.deepEqual(written, [{ step: 3 }]);
});

test('leaving the page writes what is waiting, and only once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  save({ step: 1 });
  flush();
  flush();
  t.mock.timers.tick(1000);
  assert.deepEqual(written, [{ step: 1 }]);
});

test('full or blocked storage does not stop the app', () => {
  globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  save({ step: 1 });
  assert.doesNotThrow(flush);
});
