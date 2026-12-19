/** Wiring: events in, orchestration out. No business logic lives here. */
import { getState, set, addEntries, reset, pushChat } from './store.js';
import { ingestFile, fromJson, fromText, describe } from './ingest.js';
import { verifyKey } from './gemini.js';
import * as A from './analysis.js';
import * as U from './ui.js';
import { LIMITS } from './config.js';

const SUGGESTED = [
  'Which months drained me most, and why?',
  'What was my best month?',
  'What did I get wrong this year?',
  'Was I a good manager?',
  'How did the promotion happen?',
];

/**
 * Status line. `thinking` marks the stretch where the model is generating, so the
 * wait reads as the assistant working rather than the page having stalled.
 */
function note(sel, text, { error = false, thinking = false } = {}) {
  const n = U.$(sel);
  n.textContent = text;
  n.classList.toggle('err', error);
  n.classList.toggle('thinking', thinking);
}

/* ---------- 1 · ingest ---------- */

function afterIngest() {
  U.$('#ingestSummary').textContent = describe(getState().entries).line;
  U.renderEntries();
  U.renderAudit();
}

/** Replacing the timeline invalidates every conclusion drawn from the old one. */
function clearDerivedViews() {
  U.renderEnergy();
  U.renderInsights({ onChallenge });
  U.renderPlan(null);
  U.renderStory('');
  U.clear(U.$('#chatLog'));
  note('#analysisState', '');
}

async function loadSampleYear() {
  try {
    const res = await fetch('data/sample-year.json');
    if (!res.ok) throw new Error(`sample data unavailable (${res.status})`);
    const { entries } = await res.json();
    reset();                       // also restarts entry numbering, keeping ids in step
    addEntries(fromJson(JSON.stringify(entries), 'sample-year'));
    afterIngest();
    clearDerivedViews();
  } catch (err) {
    note('#ingestSummary', `Could not load the sample year: ${err.message}`, { error: true });
  }
}

U.$('#loadDemo').addEventListener('click', loadSampleYear);

U.$('#fileInput').addEventListener('change', async (ev) => {
  const files = [...ev.target.files].slice(0, LIMITS.maxFiles);
  const problems = [];
  for (const f of files) {
    try { addEntries(await ingestFile(f)); }
    catch (err) { problems.push(err.message); }
  }
  ev.target.value = '';
  afterIngest();
  if (problems.length) {
    note('#ingestSummary', `${describe(getState().entries).line} Skipped: ${problems.join('; ')}`, { error: true });
  }
});

U.$('#addPaste').addEventListener('click', () => {
  const box = U.$('#pasteBox');
  const raw = box.value.trim().slice(0, LIMITS.maxPasteChars);
  if (!raw) return;
  addEntries(fromText(raw, 'pasted notes'));
  box.value = '';
  afterIngest();
});

U.$('#clearAll').addEventListener('click', () => {
  reset();
  afterIngest();
  clearDerivedViews();
});

/* ---------- key ---------- */

U.$('#savekey').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;   // read now: currentTarget is null once the handler awaits
  const input = U.$('#apikey');
  const key = input.value.trim();
  const pill = U.$('#keystate');
  if (!key) return;

  input.value = '';               // never leave the key sitting in the DOM
  U.setBusy(btn, true);
  pill.textContent = 'Checking…';
  try {
    const model = await verifyKey(key);
    set({ apiKey: key, model });
    pill.textContent = `Connected · ${model}`;
    pill.className = 'pill pill-ok';
    U.$('#engineName').textContent = model;
    U.$('#keyGate').hidden = true;
  } catch (err) {
    set({ apiKey: '', model: null });
    pill.textContent = `Not connected · ${err.message}`;
    pill.className = 'pill pill-warn';
    U.$('#keyGate').hidden = false;
  } finally {
    U.setBusy(btn, false, 'Use key');
  }
});

/* ---------- 2 · insights ---------- */

async function onChallenge(insight, objection) {
  note('#analysisState', 'Gemini is rethinking that conclusion…', { thinking: true });
  try {
    await A.challenge(insight.id, objection);
    U.renderInsights({ onChallenge });
    U.renderAudit();
    note('#analysisState', 'Conclusion revised — the change is recorded on the card.');
  } catch (err) {
    U.renderInsights({ onChallenge });
    note('#analysisState', err.message, { error: true });
  }
}

U.$('#runAnalysis').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;
  if (!getState().entries.length) return note('#analysisState', 'Load some entries in the Your year tab first.', { error: true });

  U.setBusy(btn, true);
  note('#analysisState', 'Gemini is reading your year…', { thinking: true });
  try {
    const { model, raw } = await A.analyseYear();
    U.renderEnergy();
    U.renderInsights({ onChallenge });
    U.renderAudit();
    const n = getState().insights.length;
    note('#analysisState', n === 0
      ? `${model} returned ${raw} conclusions but none survived evidence checking, so nothing is shown.`
      : `${n} conclusions from ${model}, each verified against your entries`
        + `${raw > n ? ` (${raw - n} discarded for unverifiable citations)` : ''}.`);
  } catch (err) {
    note('#analysisState', err.message, { error: true });
  } finally {
    U.setBusy(btn, false, 'Analyse my year');
  }
});

/* ---------- 3 · ask ---------- */

async function runQuestion(q) {
  if (!q.trim()) return;
  if (!getState().entries.length) return U.pushMessage('bot', 'Load your year in the Your year tab first.');

  U.pushMessage('user', q);
  pushChat('user', q);
  const pending = U.pushMessage('bot', 'Reading the entries…');
  try {
    const answer = await A.ask(q);
    pending.textContent = answer;
    pushChat('assistant', answer);
  } catch (err) {
    pending.textContent = `Could not answer: ${err.message}`;
    pending.classList.add('err');
  }
}

U.$('#askForm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const input = U.$('#askInput');
  const q = input.value;
  input.value = '';
  runQuestion(q);
});

for (const q of SUGGESTED) {
  const b = U.el('button', null, q);
  b.type = 'button';
  b.addEventListener('click', () => runQuestion(q));
  U.$('#suggestedQs').append(b);
}

/* ---------- 4 · plan ---------- */

U.$('#buildPlan').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;
  U.setBusy(btn, true);
  note('#planState', 'Gemini is turning the conclusions into something keepable…', { thinking: true });
  try {
    U.renderPlan(await A.makePlan());
    note('#planState', '');
  } catch (err) {
    note('#planState', err.message, { error: true });
  } finally {
    U.setBusy(btn, false, 'Draft the plan');
  }
});

/* ---------- 5 · story ---------- */

U.$('#buildStory').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;
  U.setBusy(btn, true);
  U.renderAudit();
  note('#storyState', 'Gemini is writing from public entries only…', { thinking: true });
  try {
    U.renderStory(await A.makeStory());
    note('#storyState', '');
  } catch (err) {
    note('#storyState', err.message, { error: true });
  } finally {
    U.setBusy(btn, false, 'Generate story');
  }
});

U.$('#copyStory').addEventListener('click', async () => {
  const { story } = getState();
  if (!story) return note('#storyState', 'Generate the story first.', { error: true });
  try { await navigator.clipboard.writeText(story); note('#storyState', 'Copied.'); }
  catch { note('#storyState', 'Clipboard blocked — select the text and copy manually.', { error: true }); }
});

/* ---------- tabs ---------- */

for (const t of document.querySelectorAll('[role="tab"]')) {
  t.addEventListener('click', () => U.showTab(t.dataset.tab));
  t.addEventListener('keydown', U.onTabKeydown);
}

/* ---------- boot ---------- */

U.showTab('data');
U.renderEnergy();
U.renderAudit();
loadSampleYear();
