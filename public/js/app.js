/** Wiring: page events in, actions out, then redraw from state. */
import * as actions from './actions.js';
import { engineName } from './api.js';
import { fromJson, fromText, ingestFile } from './ingest.js';
import { load, save } from './persistence.js';
import { addEntries, getState, reset, restore, watch } from './store.js';
import { describe } from './summary.js';
import * as ui from './ui.js';
import { LIMITS } from '../shared/limits.js';

const { $ } = ui;

const QUESTIONS = [
  'Which months drained me most, and why?',
  'What was my best month?',
  'What did I keep putting off?',
  'What am I not seeing about myself?',
];

/* ---------- drawing ---------- */

function drawResults() {
  ui.renderEnergy();
  ui.renderInsights({ onChallenge: challenge });
  ui.renderPlan();
  ui.renderShare();
  ui.renderSteps();
}

function drawAll(message = '', options = {}) {
  ui.renderEntries({ onPrivacyChange: () => { ui.renderShare(); ui.renderSteps(); } });
  drawResults();
  ui.renderChat();
  ui.note('#entryStatus', message, options);
}

/** Run one Gemini task from a button: show progress, then the result or the reason it failed. */
async function run(task, { button, status, working, done = '', skeleton }) {
  const label = ui.labelOf(button);
  ui.setBusy(button, true);
  ui.note(status, working, { thinking: true });
  if (skeleton) ui.showSkeleton(skeleton, 4);
  try {
    await task();
    ui.note(status, done);
  } catch (err) {
    ui.note(status, err.message, { error: true });
  } finally {
    ui.setBusy(button, false, label);
    drawResults();
  }
}

/* ---------- Your year ---------- */

const SAMPLE_NOTE = 'You are viewing a sample year. Add your own files or notes and they replace it.';

async function loadSample() {
  try {
    const res = await fetch('data/sample-year.json');
    addEntries(fromJson(await res.text(), 'sample'), { sample: true });
    drawAll(SAMPLE_NOTE);
  } catch {
    drawAll('The sample year could not be loaded. You can still add your own files.', { error: true });
  }
}

function addOwn(entries, problems = []) {
  const count = entries.length ? addEntries(entries) : 0;
  const undated = entries.filter((e) => e.undated).length;
  const messages = [
    count && `Added ${count} ${count === 1 ? 'entry' : 'entries'}. ${describe(getState().entries)}`,
    undated && `${undated} had no date and ${undated === 1 ? 'is' : 'are'} placed at 1 July.`,
    problems.length && `Skipped: ${problems.join('; ')}.`,
    count && 'Now press Analyse my year.',
  ];
  drawAll(messages.filter(Boolean).join(' '), { error: problems.length > 0 });
}

/** The header button works from any tab, so the result is always shown on Your year. */
$('#uploadData').addEventListener('click', () => $('#fileInput').click());

$('#fileInput').addEventListener('change', async ({ target }) => {
  const files = [...target.files].slice(0, LIMITS.maxFiles);
  const results = await Promise.allSettled(files.map(ingestFile));
  target.value = '';
  addOwn(
    results.flatMap((r) => r.value ?? []),
    results.flatMap((r) => (r.reason ? [r.reason.message] : [])),
  );
  ui.showTab('data');
  window.scrollTo({ top: 0 });
});

$('#addPaste').addEventListener('click', () => {
  const box = $('#pasteBox');
  const entries = fromText(box.value.slice(0, LIMITS.maxPasteChars), 'notes');
  if (!entries.length) { box.focus(); return; }
  box.value = '';
  addOwn(entries);
});

$('#loadSample').addEventListener('click', loadSample);

$('#clearAll').addEventListener('click', () => {
  reset();
  drawAll('Cleared. Add files or notes to start.');
});

/* ---------- Insights ---------- */

const analyse = () => run(actions.analyse, {
  button: $('#runAnalysis'),
  status: '#analysisStatus',
  working: 'Gemini is reading your year. This usually takes about ten seconds.',
  done: 'Every entry cited below was found in your timeline.',
  skeleton: '#insightList',
});

$('#runAnalysis').addEventListener('click', analyse);

$('#goInsights').addEventListener('click', () => {
  ui.showTab('insights', { focus: true });
  if (!getState().insights.length) analyse();
});

async function challenge(insight, objection) {
  ui.note('#analysisStatus', 'Gemini is rethinking that conclusion.', { thinking: true });
  try {
    await actions.challenge(insight, objection);
    ui.note('#analysisStatus', 'Conclusion revised. The card shows what changed.');
  } catch (err) {
    ui.note('#analysisStatus', err.message, { error: true });
  }
  drawResults();
}

/* ---------- Ask anything ---------- */

/** One question at a time, so answers always sit under the question they belong to. */
async function ask(question) {
  const buttons = document.querySelectorAll('#askForm button, #questions button');
  const setWaiting = (waiting) => buttons.forEach((button) => { button.disabled = waiting; });
  const pending = ui.showPending(question);
  setWaiting(true);
  try {
    await actions.ask(question);
    ui.renderChat();
    ui.renderSteps();
  } catch (err) {
    ui.failPending(pending, err.message);
  } finally {
    setWaiting(false);
  }
}

$('#askForm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const input = $('#askInput');
  const question = input.value.trim();
  if (!question) return;
  input.value = '';
  ask(question);
});

$('#questions').append(...QUESTIONS.map((question) => {
  const button = ui.el('button', '', question);
  button.type = 'button';
  button.addEventListener('click', () => ask(question));
  return button;
}));

/* ---------- Year ahead and Share ---------- */

$('#buildPlan').addEventListener('click', () => run(actions.draftPlan, {
  button: $('#buildPlan'),
  status: '#planStatus',
  working: 'Gemini is drafting your plan.',
  skeleton: '#planOut',
}));

$('#buildStory').addEventListener('click', () => run(actions.writeStory, {
  button: $('#buildStory'),
  status: '#storyStatus',
  working: 'Gemini is writing from your public entries.',
  done: 'Read it through before you share it.',
}));

$('#copyStory').addEventListener('click', async () => {
  const { story } = getState();
  if (!story) { ui.note('#storyStatus', 'Generate the story first.', { error: true }); return; }
  try {
    await navigator.clipboard.writeText(story);
    ui.note('#storyStatus', 'Copied.');
  } catch {
    ui.note('#storyStatus', 'Your browser blocked copying. Select the text and copy it instead.', { error: true });
  }
});

/* ---------- start ---------- */

ui.initTabs();
watch(save);

const saved = load();
if (saved) {
  restore(saved);
  drawAll(saved.sample ? SAMPLE_NOTE : 'Picked up where you left off.');
} else {
  await loadSample();
}

$('#main').classList.remove('loading');
engineName().then((name) => ui.setText('#engine', name), () => ui.setText('#engine', 'Gemini offline'));
