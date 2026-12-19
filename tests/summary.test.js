import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupByMonth, byMonth, coverage, describe, mean, measures, monthRuns, pairOnOneAxis, sourcesOf, within } from '../public/js/summary.js';

const on = (...dates) => dates.map((date) => ({ date }));

test('monthly coverage includes gaps and crosses a year boundary', () => {
  assert.deepEqual(coverage(on('2025-11-03', '2026-01-09', '2026-01-20')), [
    { key: '2025-11', count: 1 }, { key: '2025-12', count: 0 }, { key: '2026-01', count: 2 },
  ]);
});

test('coverage is limited to the latest twelve months', () => {
  const months = coverage(on('2020-01-01', '2026-06-01'));
  assert.deepEqual([months.length, months[0].key, months.at(-1).key], [12, '2025-07', '2026-06']);
});

test('consecutive months join into one run and a gap starts another', () => {
  const runs = monthRuns(on('2026-01-04', '2026-02-11', '2026-02-20', '2026-04-02'), ['2026-01', '2026-02', '2026-03', '2026-04']);
  assert.deepEqual(runs, [{ start: 0, end: 2, count: 3 }, { start: 3, end: 4, count: 1 }]);
});

test('thin coverage is admitted up front', () => {
  assert.match(describe(on('2026-01-01')), /Only 1 month covered, so expect cautious conclusions/);
});

const record = (date, text, source = 'a.csv') => ({ date, text, source });
const monthly = (text, source) => ['2026-01-01', '2026-02-01', '2026-03-01'].map((date, i) => record(date, text(i + 1), source));

test('finds repeated numbers, with thousands separators and units', () => {
  const [found] = measures(monthly((n) => `Amount: ₹${n},200 | Note: lunch`));
  assert.deepEqual([found.label, found.points.map((p) => p.value)], ['Amount', [1200, 2200, 3200]]);
});

test('does not chart mixed units, identifiers or numbers seen only twice', () => {
  const entries = [
    ...monthly((n) => `Break: ${n === 1 ? '45 min' : `${n} h`} | Order id: ${n}00`),
    record('2026-01-02', 'Rare: 1'), record('2026-02-02', 'Rare: 2'),
  ];
  assert.deepEqual(measures(entries), []);
});

test('spending written as negative is charted as positive', () => {
  assert.deepEqual(measures(monthly((n) => `Amount: -${n}`))[0].points.map((p) => p.value), [1, 2, 3]);
});

test('only measures with the same unit share an axis', () => {
  const found = measures(monthly((n) => `Sleep: ${n} h | Meetings: ${n} a week | Focus: ${n} a week | Steps: ${n}000`));
  assert.deepEqual(pairOnOneAxis(found).map((m) => m.label), ['Meetings', 'Focus']);
  assert.deepEqual(pairOnOneAxis(measures(monthly((n) => `Hours: ${n} | Cost: ${n}00`))), []);
});

test('values from the same month are averaged', () => {
  const points = [{ date: '2026-02-01', value: 2 }, { date: '2026-01-09', value: 5 }, { date: '2026-02-20', value: 4 }];
  assert.deepEqual(byMonth(points, mean), [{ key: '2026-01', value: 5 }, { key: '2026-02', value: 3 }]);
});

test('entries are grouped under every month asked for, so gaps show as empty months', () => {
  const entries = [{ date: '2026-01-04' }, { date: '2026-03-01' }, { date: '2026-03-30' }];
  assert.deepEqual(groupByMonth(entries, ['2026-01', '2026-02', '2026-03']).map((m) => m.entries.length), [1, 0, 2]);
});

test('a summary is worked out once for each version of the entries', () => {
  const entries = [{ date: '2026-01-04', source: 'Journal' }];
  assert.equal(sourcesOf(entries), sourcesOf(entries));
  assert.equal(coverage(entries), coverage(entries));
  assert.equal(sourcesOf([...entries, { date: '2026-02-01', source: 'Log' }]).size, 2);
});

test('charts only use entries from the months on show, however far back a source goes', () => {
  const entries = [{ date: '2023-05-01' }, { date: '2026-01-04' }, { date: '2026-02-01' }];
  assert.deepEqual(within(entries, ['2026-01', '2026-02']), entries.slice(1));
  assert.deepEqual(within(entries.slice(0, 1), ['2026-01']), []);
});
