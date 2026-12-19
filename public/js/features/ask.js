/** Ask anything: free questions, with a few to start from. */
import * as actions from '../actions.js';
import { getState } from '../store.js';
import * as ui from '../ui.js';

const { $ } = ui;

const SUGGESTIONS = [
  'Which months drained me most, and why?',
  'What was my best month?',
  'What did I keep putting off?',
  'What am I not seeing about myself?',
];

/** One question at a time, so answers always sit under the question they belong to. */
async function ask(question) {
  const buttons = document.querySelectorAll('#askForm button, #questions button');
  const setWaiting = (waiting) => buttons.forEach((button) => { button.disabled = waiting; });
  const pending = ui.showPending(question);
  const finished = ui.startWorking('ask', 'Gemini is finding the answer', getState().entries);
  setWaiting(true);
  try {
    await actions.ask(question);
    ui.renderChat();
    ui.renderSteps();
  } catch (err) {
    ui.failPending(pending, err.message);
  } finally {
    finished();
    setWaiting(false);
  }
}

function suggestion(question) {
  const button = ui.el('button', '', question);
  button.type = 'button';
  button.addEventListener('click', () => ask(question));
  return button;
}

export function initAsk() {
  $('#questions').append(...SUGGESTIONS.map(suggestion));
  $('#askForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const input = $('#askInput');
    const question = input.value.trim();
    if (!question) return;
    input.value = '';
    ask(question);
  });
}
