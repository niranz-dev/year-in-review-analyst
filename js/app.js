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

function note(sel, text, isError = false) {
  const n = U.$(sel);
  n.textContent = text;
  n.classList.toggle('err', isError);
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
    const res = await fetch('data/demo-year.json');
    if (!res.ok) throw new Error(`sample data unavailable (${res.status})`);
    const { entries } = await res.json();
    reset();                       // also restarts entry numbering, keeping ids in step
    addEntries(fromJson(JSON.stringify(entries), 'sample-year'));
    afterIngest();
    clearDerivedViews();
  } catch (err) {
    note('#ingestSummary', `Could not load the sample year: ${err.message}`, true);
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
    note('#ingestSummary', `${describe(getState().entries).line} Skipped: ${problems.join('; ')}`, true);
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
  const input = U.$('#apikey');
  const key = input.value.trim();
  const pill = U.$('#keystate');
  if (!key) return;

  U.setBusy(ev.currentTarget, true);
  pill.textContent = 'Checking…';
  try {
    const model = await verifyKey(key);
    if (model) {
      set({ apiKey: key, model, demo: false });
      pill.textContent = `Live · ${model}`;
      pill.className = 'pill pill-ok';
    } else {
      set({ apiKey: '', model: null, demo: true });
      pill.textContent = 'Key rejected · demo mode';
      pill.className = 'pill pill-warn';
    }
  } finally {
    U.setBusy(ev.currentTarget, false, 'Use key');
    input.value = '';     // never leave the key sitting in the DOM
  }
});

/* ---------- 2 · insights ---------- */

async function onChallenge(insight, objection) {
  note('#analysisState', 'Rethinking that conclusion…');
  try {
    await A.challenge(insight.id, objection);
    U.renderInsights({ onChallenge });
    U.renderAudit();
    note('#analysisState', 'Conclusion revised — the change is recorded on the card.');
  } catch (err) {
    U.renderInsights({ onChallenge });
    note('#analysisState', err.message, true);
  }
}

U.$('#runAnalysis').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;
  if (!getState().entries.length) return note('#analysisState', 'Load some entries on step 1 first.', true);

  U.setBusy(btn, true);
  note('#analysisState', 'Reading your year…');
  try {
    const { live } = await A.analyseYear();
    U.renderEnergy();
    U.renderInsights({ onChallenge });
    U.renderAudit();
    const n = getState().insights.length;
    note('#analysisState', n === 0
      ? 'No conclusion survived evidence checking — every citation was unverifiable, so nothing is shown.'
      : live ? `Analysed from your entries — ${n} conclusions, each linked to the entries behind it.`
             : 'Demo analysis — add a key for a live read of your own data.');
  } catch (err) {
    note('#analysisState', err.message, true);
  } finally {
    U.setBusy(btn, false, 'Analyse my year');
  }
});

/* ---------- 3 · ask ---------- */

async function runQuestion(q) {
  if (!q.trim()) return;
  if (!getState().entries.length) return U.pushMessage('bot', 'Load your year on step 1 first.');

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
  note('#planState', 'Turning conclusions into something keepable…');
  try {
    U.renderPlan(await A.makePlan());
    note('#planState', '');
  } catch (err) {
    note('#planState', err.message, true);
  } finally {
    U.setBusy(btn, false, 'Draft the plan');
  }
});

/* ---------- 5 · story ---------- */

U.$('#buildStory').addEventListener('click', async (ev) => {
  const btn = ev.currentTarget;
  U.setBusy(btn, true);
  U.renderAudit();
  note('#storyState', 'Writing from public entries only…');
  try {
    U.renderStory(await A.makeStory());
    note('#storyState', '');
  } catch (err) {
    note('#storyState', err.message, true);
  } finally {
    U.setBusy(btn, false, 'Generate story');
  }
});

U.$('#copyStory').addEventListener('click', async () => {
  const { story } = getState();
  if (!story) return note('#storyState', 'Generate the story first.', true);
  try { await navigator.clipboard.writeText(story); note('#storyState', 'Copied.'); }
  catch { note('#storyState', 'Clipboard blocked — select the text and copy manually.', true); }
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
