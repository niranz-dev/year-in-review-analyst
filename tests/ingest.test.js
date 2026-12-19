import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { fromCsv, fromIcs, fromJson, fromText, readFiles } from '../public/js/ingest.js';

describe('CSV', () => {
  test('keeps commas and doubled quotes inside quoted fields', () => {
    const [entry] = fromCsv('date,note\n2026-01-02,"shipped, ""finally"""\n', 'log.csv');
    assert.equal(entry.text, 'note: shipped, "finally"');
  });

  test('finds the date column wherever it is and leaves it out of the text', () => {
    const [entry] = fromCsv('category,when,amount\nFood,2026-02-20,8400\n', 'spend.csv');
    assert.equal(entry.date, '2026-02-20');
    assert.equal(entry.text, 'category: Food | amount: 8400');
  });

  test('reads semicolon files saved by Excel with a byte order mark', () => {
    const [entry] = fromCsv('\uFEFFdate;note\r\n14/03/2026;done\r\n', 'excel.csv');
    assert.deepEqual([entry.date, entry.text], ['2026-03-14', 'note: done']);
  });
});

describe('journals', () => {
  test('a dated line starts a new note and the date is not repeated in the text', () => {
    const entries = fromText('2026-01-01 first thing\n2026-01-09: second thing', 'notes');
    assert.deepEqual(entries.map((e) => [e.date, e.text]), [['2026-01-01', 'first thing'], ['2026-01-09', 'second thing']]);
  });

  test('notes under a dated heading take its date, and titles are not notes', () => {
    const entries = fromText('# Journal\n\n## 14 March 2026\n\nShipped the migration.\n\n- Slept badly', 'journal.md');
    assert.deepEqual(entries.map((e) => [e.date, e.text]), [['2026-03-14', 'Shipped the migration.'], ['2026-03-14', 'Slept badly']]);
  });

  test('a note with no date is kept and flagged', () => {
    const [entry] = fromText('A reflection with no date at all.', 'notes');
    assert.equal(entry.undated, true);
    assert.match(entry.date, /^\d{4}-07-01$/);
  });
});

test('calendar exports become one dated entry per event', () => {
  const [entry] = fromIcs('BEGIN:VEVENT\r\nDTSTART;TZID=Asia/Kolkata:20260314T090000\r\nSUMMARY:Launch\\, at\r\n  last\r\nEND:VEVENT', 'cal.ics');
  assert.deepEqual([entry.date, entry.text], ['2026-03-14', 'Launch, at last']);
});

test('JSON keeps the private flag and finds the list inside an object', () => {
  const [entry] = fromJson('{"entries":[{"date":"2026-06-25","text":"family","private":true}]}', 'x.json');
  assert.deepEqual([entry.date, entry.private], ['2026-06-25', true]);
});

const file = (name, content, size = content.length) => ({ name, size, text: async () => content });

test('a file that cannot be read is listed with the reason, and the others still count', async () => {
  const { entries, skipped } = await readFiles([
    file('good.csv', 'date,note\n2026-01-01,fine'),
    file('photo.png', 'x'), file('big.csv', 'x', 3e6), file('broken.json', '{oops'), file('empty.csv', 'date,note\n'),
  ]);
  assert.equal(entries.length, 1);
  assert.deepEqual(skipped.map((s) => [s.name, s.reason]), [
    ['photo.png', 'this type is not supported'],
    ['big.csv', 'it is larger than 2 MB'],
    ['broken.json', 'it is not valid JSON'],
    ['empty.csv', 'we found no entries in it'],
  ]);
});

test('every sample file offered for download can be read back in, with all its dates', async () => {
  const dir = new URL('../public/samples/', import.meta.url);
  const names = (await readdir(dir)).filter((name) => !name.endsWith('.zip'));
  const { entries, skipped } = await readFiles(await Promise.all(names.map(async (name) => file(name, await readFile(new URL(name, dir), 'utf8')))));
  assert.deepEqual([names.length, entries.length, skipped.length], [4, 39, 0]);
  assert.ok(entries.every((e) => !e.undated));
});
