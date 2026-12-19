/** The checklist card: where the user is, and a way to jump to what is next. */
import { $, counter, el, icon, setCount } from './dom.js';
import { getState } from '../store.js';
import { showTab } from './tabs.js';

const STEPS = [
  { icon: 'list', title: 'Load a year', tab: 'data', todo: 'Upload files or use the demo',
    done: (s) => s.entries.length && `${s.entries.length} entries ready` },
  { icon: 'lock', title: 'Check the entries', tab: 'entries', todo: 'See what was read, mark any private',
    done: (s) => s.entries.some((e) => e.private) && `${s.entries.filter((e) => e.private).length} marked private` },
  { icon: 'spark', title: 'See the insights', tab: 'insights', todo: 'Patterns, turning points, blind spots',
    done: (s) => s.insights.length && `${s.insights.length} conclusions` },
  { icon: 'chat', title: 'Ask a question', tab: 'ask', todo: 'Anything about the year',
    done: (s) => s.chat.length && `${s.chat.length / 2} answered` },
  { icon: 'flag', title: 'Plan next year', tab: 'plan', todo: 'Realistic goals from the insights', done: (s) => s.plan && `${s.plan.goals.length} goals` },
  { icon: 'share', title: 'Write the story', tab: 'story', todo: 'A version that is safe to share', done: (s) => s.story && 'Ready to share' },
];

function stepItem(step, result) {
  const tick = el('span', 'tick-mark', icon('check'));
  const button = el('button', result ? 'step done' : 'step',
    el('span', 'step-icon', icon(step.icon)),
    el('span', 'step-text', el('b', null, step.title), el('small', null, result ? counter(result) : step.todo)),
    tick,
    el('span', 'sr-only', result ? 'Done' : 'Not done yet'));
  button.type = 'button';
  button.addEventListener('click', () => showTab(step.tab, { focus: true }));
  return el('li', null, button);
}

export function renderSteps() {
  const state = getState();
  const results = STEPS.map((step) => step.done(state));
  setCount('#stepShare', `${Math.round((results.filter(Boolean).length / STEPS.length) * 100)}%`);
  $('#stepList').replaceChildren(...STEPS.map((step, i) => stepItem(step, results[i])));
}
