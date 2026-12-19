/** Wiring: events in, orchestration out. No business logic lives here. */
import { getState, set, addEntries, reset } from './store.js';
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
  const { entries } = getState();
  U.$('#ingestSummary').textContent = describe(entries).line;
  U.renderEntries();
  U.renderAudit();
}

U.$('#loadDemo').addEventListener('click', async () => {
  const res = await fetch('data/demo-year.json');
  const { entries } = await res.json();
  reset();
  addEntries(fromJson(JSON.stringify(entries), 'sample-year'));
  afterIngest();
});

U.$('#fileInput').addEventListener('change', async (ev) => {
  const files = [...ev.target.files].slice(0, LIMITS.maxFiles);
  const problems = [];
  for (const f of files) {
    try { addEntries(await ingestFile(f)); }
    catch (err) { problems.push(err.message); }
  }
  ev.target.value = '';
  afterIngest();
  if (problems.length) note('#ingestSummary', `${describe(getState().entries).line} Skipped: ${problems.join('; ')}`, true);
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
  U.renderEnergy();
  U.renderInsights({ onChallenge });
  U.renderPlan(null);
  U.renderStory('');
});

/* ---------- key ---------- */

U.$('#savekey').addEventListener('click', async () => {
  const input = U.$('#apikey');
  const key = input.value.trim();
  const state = U.$('#keystate');
  if (!key) return;
  state.textContent = 'Checking…';
  const model = await verifyKey(key);
  if (model) {
    set({ apiKey: key, model, demo: false });
    state.textContent = `Live · ${model}`;
    state.className = 'pill pill-ok';
  } else {
    set({ apiKey: '', model: null, demo: true });
    state.textContent = 'Key rejected · demo mode';
    state.className = 'pill pill-warn';
  }
  input.value = '';
});

/* ---------- 2 · insights ---------- */

async function onChallenge(insight) {
  const objection = window.prompt(
    `What do you think is wrong about this?\n\n"${insight.title}"`,
    'This reads the cause backwards — ');
  if (!objection || !objection.trim()) return;
  note('#analysisState', 'Rethinking that conclusion…');
  try {
    await A.challenge(insight.id, objection.trim());
    U.renderInsights({ onChallenge });
    note('#analysisState', 'Conclusion revised — the change is recorded on the card.');
  } catch (err) {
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
    note('#analysisState', live ? 'Analysed from your entries.' : 'Demo analysis — add a key for a live read of your own data.');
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
  getState().chat.push({ role: 'user', text: q });
  const pending = U.pushMessage('bot', 'Reading the entries…');
  try {
    const answer = await A.ask(q);
    pending.textContent = answer;
    getState().chat.push({ role: 'assistant', text: answer });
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

(function mountSuggestions() {
  const box = U.$('#suggestedQs');
  for (const q of SUGGESTED) {
    const b = U.el('button', null, q);
    b.type = 'button';
    b.addEventListener('click', () => runQuestion(q));
    box.append(b);
  }
})();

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

document.querySelectorAll('.tab').forEach((t) =>
  t.addEventListener('click', () => U.showTab(t.dataset.tab)));

/* ---------- boot ---------- */

U.showTab('data');
U.renderEnergy();
U.renderAudit();
U.$('#loadDemo').click();
