/** Insights, Year ahead and Share: ask Gemini for a result, and redraw when it arrives. */
import * as actions from '../actions.js';
import { lastModel } from '../api.js';
import { activeSession, getState } from '../store.js';
import * as ui from '../ui.js';
import { publicEntries } from '../../shared/privacy.js';

const { $ } = ui;

/** Each result Gemini can write, by the tab it belongs to. */
const RESULTS = {
  insights: {
    write: actions.analyse,
    isMissing: ({ insights }) => !insights.length,
    button: '#runAnalysis',
    label: 'Analyse my year',
    status: '#analysisStatus',
    skeleton: '#insightList',
    title: 'Gemini is reading your year',
    working: () => 'Gemini is reading every entry. This usually takes about ten seconds.',
    done: 'Every entry listed below was matched to the data.',
  },
  plan: {
    write: actions.draftPlan,
    isMissing: ({ plan }) => !plan,
    button: '#buildPlan',
    label: 'Draft my plan',
    status: '#planStatus',
    skeleton: '#planOut',
    title: 'Gemini is planning your next year',
    working: ({ insights }) => (insights.length ? 'Gemini is drafting your plan.' : 'Gemini is analysing your year first, then drafting the plan.'),
    done: 'It is limited to the pace these entries show.',
  },
  story: {
    write: actions.writeStory,
    isMissing: ({ story }) => !story,
    button: '#buildStory',
    label: 'Write my story',
    status: '#storyStatus',
    title: 'Gemini is writing your story',
    reads: publicEntries,
    working: () => 'Gemini is writing from your public entries.',
    done: 'Please read it through before you share it.',
  },
};

const openInsights = () => ui.showTab('insights', { focus: true });

export function drawResults() {
  ui.renderFindings({ onOpen: openInsights });
  ui.renderEnergy();
  ui.renderInsights({ onChallenge: challenge });
  ui.renderPlan();
  ui.renderShare();
  ui.renderSteps();
  ui.setText('#goInsights .go-label', getState().insights.length ? 'See the insights' : 'Analyse my year');
}

/** Show progress, then the result or the reason it failed. */
async function run(name) {
  const { write, button: selector, label, status, skeleton, title, reads = (entries) => entries, working, done } = RESULTS[name];
  const button = $(selector);
  if (button.disabled) return;   // this one is already being written
  const session = activeSession();
  const note = (...args) => { if (activeSession() === session) ui.note(status, ...args); };
  const started = performance.now();
  const finished = ui.startWorking(name, title, reads(getState().entries));
  button.classList.remove('next-step');
  ui.setBusy(button, true);
  note(working(getState()), { thinking: true });
  if (skeleton) ui.showSkeleton(skeleton, 4);
  try {
    await write();
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    note(`Written live by ${lastModel()} in ${seconds} seconds. ${done}`);
  } catch (err) {
    note(err.message, { error: true });
  } finally {
    finished();
    ui.setBusy(button, false, label);
    drawResults();
    ui.animate(button.closest('.panel'));
  }
}

async function challenge(insight, objection) {
  ui.note('#analysisStatus', 'Gemini is reconsidering that conclusion.', { thinking: true });
  const finished = ui.startWorking('insights', 'Gemini is thinking again', getState().entries);
  try {
    await actions.challenge(insight, objection);
    ui.note('#analysisStatus', 'Conclusion reconsidered. The card shows what changed.');
  } catch (err) {
    ui.note('#analysisStatus', err.message, { error: true });
  } finally {
    finished();
  }
  drawResults();
}

async function copyStory() {
  const { story } = getState();
  if (!story) { ui.note('#storyStatus', 'Write the story first, then copy it.', { error: true }); return; }
  try {
    await navigator.clipboard.writeText(story);
    ui.note('#storyStatus', 'Copied.');
  } catch {
    ui.note('#storyStatus', 'Your browser blocked copying. Select the text and copy it instead.', { error: true });
  }
}

/**
 * In the demo, opening a tab writes its result straight away. With the user's own data,
 * nothing is sent to Gemini until they press the button.
 */
export function onTabOpen(tab) {
  ui.refreshWorking();
  ui.animate(ui.openPanel());
  const result = RESULTS[tab];
  if (!result?.isMissing(getState())) return;
  if (activeSession() === 'demo') run(tab);
  else if (!$(result.status).textContent) {
    const { entries } = getState();
    $(result.button).classList.add('next-step');
    ui.note(result.status, `Your ${entries.length} entries are ready. Press the blue “${result.label}” button and Gemini starts. Nothing is sent until you do.`);
  }
}

export function initResults() {
  for (const [name, { button }] of Object.entries(RESULTS)) $(button).addEventListener('click', () => run(name));
  $('#allFindings').addEventListener('click', openInsights);
  $('#copyStory').addEventListener('click', copyStory);
  $('#goInsights').addEventListener('click', () => {
    openInsights();
    if (RESULTS.insights.isMissing(getState())) run('insights');   // does nothing if the tab already started it
  });
}
