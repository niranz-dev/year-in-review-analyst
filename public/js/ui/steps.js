/** The checklist card: where the user is, and a way to jump to what is next. */
import { $, el, icon, setText } from './dom.js';
import { getState } from '../store.js';
import { showTab } from './tabs.js';

const STEPS = [
  { icon: 'list', title: 'Load your year', tab: 'data', todo: 'Upload files or add notes',
    done: (s) => s.entries.length && `${s.entries.length} entries ready` },
  { icon: 'spark', title: 'Find the patterns', tab: 'insights', todo: 'Analyse your year',
    done: (s) => s.insights.length && `${s.insights.length} conclusions` },
  { icon: 'chat', title: 'Ask a question', tab: 'ask', todo: 'Anything about your year',
    done: (s) => s.chat.length && `${s.chat.length / 2} answered` },
  { icon: 'flag', title: 'Plan next year', tab: 'plan', todo: 'Draft your goals', done: (s) => s.plan && `${s.plan.goals.length} goals` },
  { icon: 'share', title: 'Write your story', tab: 'story', todo: 'Create a version to share', done: (s) => s.story && 'Ready to share' },
];

function stepItem(step, result) {
  const tick = el('span', 'tick-mark', icon('check'));
  const button = el('button', result ? 'step done' : 'step',
    el('span', 'step-icon', icon(step.icon)),
    el('span', 'step-text', el('b', null, step.title), el('small', null, result || step.todo)),
    tick,
    el('span', 'sr-only', result ? 'Done' : 'Not done yet'));
  button.type = 'button';
  button.addEventListener('click', () => showTab(step.tab, { focus: true }));
  return el('li', null, button);
}

export function renderSteps() {
  const state = getState();
  const results = STEPS.map((step) => step.done(state));
  setText('#stepShare', `${Math.round((results.filter(Boolean).length / STEPS.length) * 100)}%`);
  $('#stepList').replaceChildren(...STEPS.map((step, i) => stepItem(step, results[i])));
}
