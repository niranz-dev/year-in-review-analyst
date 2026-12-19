/** Unit tests for the pure logic: parsing, evidence verification and the privacy boundary. */
import { parseCsvRows, fromCsv, fromJson, fromText, findDate, describe, resetIds, fromIcs } from '../js/ingest.js';
import { corpus } from '../js/prompts.js';
import { getState } from '../js/store.js';
import { scrub, shareableInsights, publicEntries } from '../js/privacy.js';
import { safeJson } from '../js/gemini.js';
import { verifyInsights, challenge } from '../js/analysis.js';
import { set, reset } from '../js/store.js';

export const suite = [];
const test = (name, fn) => suite.push({ name, fn });
const eq = (a, b, msg) => {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`${msg || 'mismatch'}\n  expected ${B}\n  got      ${A}`);
};
const ok = (v, msg) => { if (!v) throw new Error(msg || 'expected truthy'); };

/* ---- ingestion ---- */

test('CSV reader keeps commas inside quoted fields', () => {
  const rows = parseCsvRows('date,note\n2026-01-02,"shipped, finally"\n');
  eq(rows[1], ['2026-01-02', 'shipped, finally']);
});

test('CSV reader unescapes doubled quotes', () => {
  const rows = parseCsvRows('a\n"he said ""no"""\n');
  eq(rows[1], ['he said "no"']);
});

test('CSV import finds the date column and folds the rest into prose', () => {
  const out = fromCsv('when,category,amount\n2026-02-20,Food,8400\n', 'spend.csv');
  eq(out.length, 1);
  eq(out[0].date, '2026-02-20');
  ok(out[0].text.includes('category: Food'), 'other columns should survive');
  ok(!out[0].text.includes('2026-02-20'), 'date column should not be duplicated into the text');
});

test('dates are read in both ISO and day-first form', () => {
  eq(findDate('on 2026-03-14 we shipped'), '2026-03-14');
  eq(findDate('14/03/2026 we shipped'), '2026-03-14');
});

test('undated text still produces an entry rather than being dropped', () => {
  const out = fromText('A reflection with no date at all, written freely.', 'notes');
  eq(out.length, 1);
  ok(out[0].date, 'a fallback date must be assigned');
});

test('journals split on blank lines and on date-led lines', () => {
  const out = fromText('2026-01-01 first thing happened here\n2026-01-09 second thing happened here', 'j');
  eq(out.length, 2);
});

test('JSON import carries the private flag through', () => {
  const out = fromJson('[{"date":"2026-06-25","text":"family emergency","private":true}]', 'x');
  eq(out[0].private, true);
});

test('coverage summary warns when the year is sparse', () => {
  const sparse = fromJson('[{"date":"2026-01-01","text":"only entry of the whole year"}]', 'x');
  ok(describe(sparse).line.includes('sparse'), 'thin data should set expectations up front');
});

/* ---- evidence verification ---- */

test('insights citing entries that do not exist are dropped', () => {
  reset();
  set({ entries: [{ id: 'e001', date: '2026-01-01', source: 's', text: 't', private: false }] });
  const out = verifyInsights([{ id: 'i1', kind: 'pattern', title: 'ghost', detail: 'd', confidence: 'high', thinEvidence: '', evidenceIds: ['e999'] }]);
  eq(out.length, 0, 'a claim with no real evidence must not reach the user');
});

test('partly hallucinated citations downgrade confidence and are labelled', () => {
  reset();
  set({ entries: [{ id: 'e001', date: '2026-01-01', source: 's', text: 't', private: false }] });
  const [out] = verifyInsights([{ id: 'i1', kind: 'pattern', title: 'x', detail: 'd', confidence: 'high', thinEvidence: '', evidenceIds: ['e001', 'e999'] }]);
  eq(out.evidenceIds, ['e001']);
  eq(out.confidence, 'low', 'one real citation plus one invented one is the weakest case');
  ok(out.thinEvidence.length > 0, 'the downgrade must be explained, not silent');
});

test('a single supporting entry can never be high confidence', () => {
  reset();
  set({ entries: [{ id: 'e001', date: '2026-01-01', source: 's', text: 't', private: false }] });
  const [out] = verifyInsights([{ id: 'i1', kind: 'pattern', title: 'x', detail: 'd', confidence: 'high', thinEvidence: '', evidenceIds: ['e001'] }]);
  ok(out.confidence !== 'high', 'one entry is an anecdote, not a pattern');
});

/* ---- privacy boundary ---- */

test('private entries are withheld from the public set', () => {
  const entries = [
    { id: 'e001', private: false, text: 'public' },
    { id: 'e002', private: true, text: 'secret' },
  ];
  eq(publicEntries(entries).map((e) => e.id), ['e001']);
});

test('any conclusion resting on a private entry is blocked from the story', () => {
  const entries = [{ id: 'e001', private: false }, { id: 'e002', private: true }];
  const insights = [
    { title: 'safe', evidenceIds: ['e001'] },
    { title: 'leaky', evidenceIds: ['e001', 'e002'] },
  ];
  const { kept, blocked } = shareableInsights(insights, entries);
  eq(kept.map((k) => k.title), ['safe']);
  eq(blocked.map((b) => b.title), ['leaky'], 'mixed evidence still counts as private');
});

test('identifiers are scrubbed from anything about to be shared', () => {
  const out = scrub('reach me at a.person@example.com or 9876543210, spent Rs. 8,400');
  ok(!out.includes('@example.com'), 'email must go');
  ok(!out.includes('9876543210'), 'phone must go');
  ok(!out.includes('8,400'), 'amount must go');
});

/* ---- model response handling ---- */

test('JSON wrapped in a code fence is still read', () => {
  eq(safeJson('```json\n{"a":1}\n```'), { a: 1 });
});

test('JSON surrounded by chatter is still read', () => {
  eq(safeJson('Sure! {"a":[1,2]} hope that helps'), { a: [1, 2] });
});

test('unparseable output raises rather than returning junk', () => {
  let threw = false;
  try { safeJson('no json here at all'); } catch { threw = true; }
  ok(threw, 'a silent empty result would look like a real answer');
});


/* ---- regressions ---- */

test('REGRESSION: reloading the timeline restarts entry ids, keeping citations valid', () => {
  // Entry ids used to keep climbing across reloads, so a second load produced e036+
  // while the analysis still cited e001-e035 - every insight was silently discarded.
  resetIds();
  const first = fromJson('[{"date":"2026-01-01","text":"first load of the year"}]', 'x');
  eq(first[0].id, 'e001');
  reset();
  const second = fromJson('[{"date":"2026-01-01","text":"second load of the year"}]', 'x');
  eq(second[0].id, 'e001', 'ids must restart or existing citations break');
});

test('REGRESSION: reset clears conclusions, not just entries', () => {
  reset();
  set({ entries: [{ id: 'e001', date: '2026-01-01', source: 's', text: 't', private: false }],
        insights: [{ id: 'i1', evidenceIds: ['e001'] }], plan: { goals: [] }, story: 'x' });
  reset();
  eq(getState().insights, []);
  eq(getState().plan, null);
  eq(getState().story, null, 'a story about a cleared year must not survive');
});

test('REGRESSION: the prompt corpus never cuts an entry in half', () => {
  const entries = [
    { id: 'e001', date: '2026-01-01', source: 's', text: 'x'.repeat(50) },
    { id: 'e002', date: '2026-02-01', source: 's', text: 'y'.repeat(50) },
  ];
  const out = corpus(entries, 80);          // only the first entry fits
  ok(out.includes('[e001]'), 'the entry that fits must be whole');
  ok(!out.includes('[e002] 2026-02-01 (s) yyyy'), 'a partial entry would sever its id');
  ok(out.includes('[NOTE]'), 'the model must be told its view is partial');
  ok(/1 further entries were omitted/.test(out), 'the omission count must be accurate');
});

test('corpus passes everything through when it fits', () => {
  const entries = [{ id: 'e001', date: '2026-01-01', source: 's', text: 'short' }];
  const out = corpus(entries, 10_000);
  ok(out.includes('[e001]'));
  ok(!out.includes('[NOTE]'), 'no omission note when nothing was omitted');
});

test('iCalendar exports become one dated entry per event', () => {
  const out = fromIcs('BEGIN:VEVENT\r\nDTSTART;TZID=Asia/Kolkata:20260314T090000\r\nSUMMARY:Launch\\, at\r\n  last\r\nEND:VEVENT', 'cal.ics');
  eq(out.length, 1);
  eq([out[0].date, out[0].text], ['2026-03-14', 'Launch, at last']);
});

test('US-style dates do not produce an impossible month', () => {
  eq(findDate('03/14/2026 coffee'), '2026-03-14');
});

test('REGRESSION: a private entry cited fifth still blocks the insight from sharing', () => {
  reset();
  const entries = [1, 2, 3, 4, 5].map((n) => ({ id: `e00${n}`, date: '2026-01-01', source: 's', text: 't', private: n === 5 }));
  set({ entries });
  const checked = verifyInsights([{ id: 'i1', title: 'x', confidence: 'high', evidenceIds: entries.map((e) => e.id) }]);
  eq(shareableInsights(checked, entries).kept, []);
});

test('REGRESSION: a challenge whose revision cites nothing real is refused', async () => {
  reset();
  const entries = [{ id: 'e001', date: '2026-01-01', source: 's', text: 't', private: false }];
  set({ apiKey: 'test', entries, insights: [{ id: 'i1', title: 'original', detail: 'd', evidenceIds: ['e001'], revisions: [] }] });
  const realFetch = globalThis.fetch;
  const reply = JSON.stringify({ title: 'new', detail: 'd', confidence: 'high', thinEvidence: '', evidenceIds: ['e999'], whatChanged: 'x' });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: reply }] } }] }) });
  let message = '';
  try { await challenge('i1', 'I disagree'); } catch (err) { message = err.message; } finally { globalThis.fetch = realFetch; set({ apiKey: '' }); }
  ok(message.includes('original stands'), 'an unsupported revision must not replace the insight');
  eq(getState().insights[0].title, 'original');
});
