import assert from 'node:assert/strict';
import { test } from 'node:test';
import { admit, visitorFrom } from '../server/rate-limit.js';

/** Make `count` requests, one every `gap` milliseconds, and return how many were allowed. */
function send(count, gap, times = [], start = 0) {
  let allowed = 0;
  for (let i = 0; i < count; i++) {
    const result = admit(times, start + i * gap);
    times = result.times;
    allowed += result.allowed;
  }
  return { allowed, times };
}

test('a burst stops at 30, and works again a minute later', () => {
  const { allowed, times } = send(40, 10);
  assert.equal(allowed, 30);
  assert.equal(admit(times, 61_000).allowed, true);
});

test('a steady stream stops at 300 an hour', () => {
  assert.equal(send(350, 5_000).allowed, 300);
});

test('addresses in one IPv6 range count as the same visitor', () => {
  assert.equal(visitorFrom('2401:4900:1c2b:77aa:1::1'), visitorFrom('2401:4900:1c2b:77aa:9:8:7:6'));
  assert.notEqual(visitorFrom('203.0.113.9'), visitorFrom('203.0.113.10'));
});

test('password guesses run out sooner than questions do', () => {
  const tries = (kind) => {
    let times = [];
    let allowed = 0;
    for (let i = 0; i < 100; i += 1) {
      const result = admit(times, 1000 + i, kind);
      times = result.times;
      if (result.allowed) allowed += 1;
    }
    return allowed;
  };
  assert.deepEqual([tries('login'), tries('task')], [15, 30]);
});
