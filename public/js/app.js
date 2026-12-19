/** Wiring: page events in, actions out, then redraw from state. */
import * as actions from './actions.js';
import { lastModel, onSignedOut, signIn, signOut, status, useModel } from './api.js';
import { fromJson, fromText, readFiles } from './ingest.js';
import { isSignedIn, load, loadModel, save, saveModel, saveSignedIn, saveTourSeen, tourSeen } from './persistence.js';
import { activeSession, addEntries, clearSession, getState, openSession, restore, set, watch } from './store.js';
import { describe } from './summary.js';
import * as ui from './ui.js';
import { LIMITS } from '../shared/limits.js';

const { $ } = ui;

const SAMPLES = ['journal.md', 'invoices.csv', 'calendar.ics', 'retrospectives.json'];
const QUESTIONS = [
  'Which months drained me most, and why?',
  'What was my best month?',
  'What did I keep putting off?',
  'What am I not seeing about myself?',
];

const TOUR_DELAY_MS = 1300;   // lets the opening numbers settle first

/* ---------- drawing ---------- */

function drawResults() {
  ui.renderFindings({ onOpen: () => ui.showTab('insights', { focus: true }) });
  ui.renderEnergy();
  ui.renderInsights({ onChallenge: challenge });
  ui.renderPlan();
  ui.renderShare();
  ui.renderSteps();
  ui.setText('#goInsights .go-label', getState().insights.length ? 'See the insights' : 'Analyse my year');
}

const openPanel = () => document.querySelector('.panel:not([hidden])');

function drawAll(message = '', options = {}) {
  ui.renderSource();
  ui.renderOverview();
  ui.renderEntries({ onPrivacyChange: () => { ui.renderOverview(); ui.renderShare(); ui.renderSteps(); } });
  drawResults();
  ui.renderChat();
  for (const status of ['#analysisStatus', '#planStatus', '#storyStatus']) ui.note(status, '');
  ui.note('#entryStatus', message, options);
  ui.animate(openPanel());
}

function switchTo(session, message) {
  openSession(session);
  drawAll(message);
}

/** Run one Gemini task from a button: show progress, then the result or the reason it failed. */
async function run(task, { button, status, working, done = '', skeleton }) {
  const session = activeSession();
  const note = (...args) => { if (activeSession() === session) ui.note(status, ...args); };
  if (button.disabled) return;
  const label = ui.labelOf(button);
  const started = performance.now();
  ui.setBusy(button, true);
  note(working, { thinking: true });
  if (skeleton) ui.showSkeleton(skeleton, 4);
  try {
    await task();
    note(`Written live by ${lastModel()} in ${((performance.now() - started) / 1000).toFixed(1)} seconds. ${done}`);
  } catch (err) {
    note(err.message, { error: true });
  } finally {
    ui.setBusy(button, false, label);
    drawResults();
    ui.animate(button.closest('.panel'));
  }
}

/* ---------- signing in ---------- */

/** Show the dashboard. Someone here for the first time is then shown around. */
function enter() {
  ui.showApp();
  ui.animate(openPanel());
  if (!tourSeen()) setTimeout(ui.startTour, TOUR_DELAY_MS);
}

function leave(message) {
  saveSignedIn(false);
  ui.showLogin(message);
}

ui.initLogin({
  onSubmit: async (username, password) => {
    await signIn(username, password);
    saveSignedIn(true);
    enter();
  },
});

$('#signOut').addEventListener('click', async () => {
  await signOut().catch(() => {});   // when offline, the cookie still runs out by itself
  leave();
});

onSignedOut(() => leave('Your sign-in has ended. Please sign in again.'));

/* ---------- demo data and your data ---------- */

async function loadDemo() {
  if (getState('demo').entries.length) return;
  const res = await fetch('data/demo-year.json');
  addEntries(fromJson(await res.text(), 'Demo'), 'demo');
}

$('#useDemo').addEventListener('click', () => switchTo('demo'));
$('#useOwn').addEventListener('click', () => (getState('own').entries.length ? switchTo('own') : ui.openUpload()));
$('#clearOwn').addEventListener('click', () => {
  clearSession('own');
  switchTo('demo', 'Your data was removed from this browser. Showing the demo again.');
});

/** Uploads and notes always go to "Your data". The demo is never changed. */
function addOwn(entries, skipped = []) {
  openSession('own');
  const count = addEntries(entries);
  set({ skipped });
  const undated = entries.filter((e) => e.undated).length;
  const messages = [
    count ? `Added ${count} ${count === 1 ? 'entry' : 'entries'}. ${describe(getState().entries)}` : 'These entries are already in your data.',
    getState().entries.length === LIMITS.maxEntries && `Only the first ${LIMITS.maxEntries} entries are kept.`,
    count && undated && `${undated} had no date and ${undated === 1 ? 'is' : 'are'} placed at 1 July.`,
    skipped.length && `${skipped.length} ${skipped.length === 1 ? 'file' : 'files'} could not be read: see the Entries tab.`,
    !getState().insights.length && 'Next, press Analyse my year.',
  ];
  ui.closeUpload();
  drawAll(messages.filter(Boolean).join(' '));
  ui.showTab('data');
  window.scrollTo({ top: 0 });
}

/** Long enough to see what is happening, short enough not to wait for. */
const STEP_MS = 320;
const pause = () => new Promise((resolve) => { setTimeout(resolve, STEP_MS); });

async function readAndAdd(files) {
  const { entries, skipped } = await readFiles(files.slice(0, LIMITS.maxFiles));
  if (entries.length) addOwn(entries, skipped);
  else ui.showUploadError(skipped.map(({ name, reason }) => `${name}: ${reason}.`).join(' '));
}

async function upload(files) {
  if (!files.length) return;
  ui.openUpload();
  ui.showReading(files.length);
  await pause();
  await readAndAdd(files);
}

/** The samples go through the same reader as any other file, ticked off one at a time. */
async function trySamples() {
  const files = [];
  try {
    for (const name of SAMPLES) {
      ui.showSampleProgress(SAMPLES, files.length);
      const [res] = await Promise.all([fetch(`samples/${name}`), pause()]);
      if (!res.ok) throw new Error(name);
      files.push(new File([await res.blob()], name));
    }
    ui.showSampleProgress(SAMPLES, files.length);
    await pause();
    await readAndAdd(files);
  } catch {
    ui.showUploadError('The samples could not be loaded. Please check your connection and try again.');
  }
}

$('#addPaste').addEventListener('click', () => {
  const box = $('#pasteBox');
  const entries = fromText(box.value.slice(0, LIMITS.maxPasteChars), 'Your notes');
  if (!entries.length) { box.focus(); return; }
  box.value = '';
  addOwn(entries);
});

/* ---------- Insights ---------- */

const analyse = () => run(actions.analyse, {
  button: $('#runAnalysis'),
  status: '#analysisStatus',
  working: 'Gemini is reading every entry. This usually takes about ten seconds.',
  done: 'Every entry listed below was matched to the data.',
  skeleton: '#insightList',
});

$('#runAnalysis').addEventListener('click', analyse);

$('#allFindings').addEventListener('click', () => ui.showTab('insights', { focus: true }));

$('#goInsights').addEventListener('click', () => {
  ui.showTab('insights', { focus: true });
  if (!getState().insights.length) analyse();   // does nothing if the tab already started it
});

async function challenge(insight, objection) {
  ui.note('#analysisStatus', 'Gemini is reconsidering that conclusion.', { thinking: true });
  try {
    await actions.challenge(insight, objection);
    ui.note('#analysisStatus', 'Conclusion reconsidered. The card shows what changed.');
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

const draftPlan = () => run(actions.draftPlan, {
  button: $('#buildPlan'),
  status: '#planStatus',
  working: getState().insights.length ? 'Gemini is drafting your plan.' : 'Gemini is analysing your year first, then drafting the plan.',
  done: 'It is limited to the pace these entries show.',
  skeleton: '#planOut',
});

$('#buildPlan').addEventListener('click', draftPlan);

const writeStory = () => run(actions.writeStory, {
  button: $('#buildStory'),
  status: '#storyStatus',
  working: 'Gemini is writing from your public entries.',
  done: 'Please read it through before you share it.',
});

$('#buildStory').addEventListener('click', writeStory);

$('#copyStory').addEventListener('click', async () => {
  const { story } = getState();
  if (!story) { ui.note('#storyStatus', 'Write the story first, then copy it.', { error: true }); return; }
  try {
    await navigator.clipboard.writeText(story);
    ui.note('#storyStatus', 'Copied.');
  } catch {
    ui.note('#storyStatus', 'Your browser blocked copying. Select the text and copy it instead.', { error: true });
  }
});

/* ---------- start ---------- */

/**
 * In the demo, opening a tab produces its result straight away. With the user's own data,
 * nothing is sent to Gemini until they press the button.
 */
function onTabOpen(tab) {
  ui.animate(openPanel());
  const { insights, plan, story } = getState();
  const waiting = {
    insights: !insights.length && { start: analyse, status: '#analysisStatus', button: 'Analyse my year' },
    plan: !plan && { start: draftPlan, status: '#planStatus', button: 'Draft my plan' },
    story: !story && { start: writeStory, status: '#storyStatus', button: 'Write my story' },
  }[tab];
  if (!waiting) return;
  if (activeSession() === 'demo') waiting.start();
  else if (!$(waiting.status).textContent) ui.note(waiting.status, `Press "${waiting.button}" when you are ready. Nothing is sent to Gemini until then.`);
}

ui.initTabs({ onOpen: onTabOpen });
ui.initUpload({ onFiles: upload, onSamples: trySamples });
ui.initTour({ onEnd: saveTourSeen });

const saved = load();
if (saved) restore(saved);
watch(save);
try {
  await loadDemo();
  drawAll();
} catch {
  drawAll('The demo data could not be loaded. You can still upload your own files.', { error: true });
}
$('#main').classList.remove('loading');
if (isSignedIn()) enter();

/** Show the real state of the connection, and let the user pick which Gemini model answers. */
async function connect() {
  const ai = await status().catch(() => ({ connected: false }));
  const remembered = ai.models?.find((m) => m.id === loadModel());
  const chosen = (remembered ?? ai.models?.[0])?.id;
  useModel(chosen);
  ui.renderAi(ai, { chosen, onChoose: (id) => { useModel(id); saveModel(id); } });
}

ui.initAi();
connect();
