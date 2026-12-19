/** The Year ahead tab: capacity, goals and what to drop. */
import { $, el, icon, setCount } from './dom.js';
import { citedEntries, getState } from '../store.js';
import { evidenceChips } from './evidence.js';
import { guideCards } from './guide.js';

const GUIDE = [
  { icon: 'calendar', title: 'What you can sustain', text: 'How many big pushes your own year shows you can carry at once.' },
  { icon: 'flag', title: 'Three or four goals', text: 'Each with a first step for this week, milestones by quarter, and what is most likely to derail it.' },
  { icon: 'cross', title: 'What to drop', text: 'Commitments to let go of on purpose, taken from what drained you.' },
];

/** "Q1: ship it" becomes a Q1 badge and its text; unlabelled milestones are numbered. */
function milestone(text, index) {
  const [, quarter, rest] = /^(Q\d)\s*[:.–-]\s*(.+)$/s.exec(text) ?? [null, String(index + 1), text];
  return el('li', null, el('span', 'num', quarter), rest);
}

function goalCard(goal, index) {
  const basis = citedEntries(goal.basedOn);
  return el('article', 'card',
    el('div', 'goal-head', el('span', 'num', String(index + 1)), el('h4', null, goal.goal)),
    el('p', 'body', goal.why),
    el('p', 'callout good', el('b', null, 'This week: '), goal.firstStep),
    el('ul', 'steps', ...goal.milestones.map(milestone)),
    el('p', 'callout', el('b', null, 'What could derail it: '), goal.risk),
    basis.length ? el('p', 'label', 'Based on') : null,
    basis.length ? evidenceChips(basis) : null);
}

export function renderPlan() {
  const { insights, plan } = getState();
  setCount('#statPlanBasis', insights.length || '–');
  setCount('#statGoals', plan ? plan.goals.length : '–');
  setCount('#statDropping', plan ? plan.notDoing.length : '–');
  $('#planOut').replaceChildren(...(plan ? [
    el('section', 'card capacity wide', el('h3', null, 'What you can sustain'), el('p', null, plan.capacityNote)),
    ...plan.goals.map(goalCard),
    el('section', 'card dark wide', el('div', 'card-head', el('h3', null, 'Deliberately not doing')),
      el('ul', 'dropping', ...plan.notDoing.map((text) => el('li', null, icon('cross'), text)))),
  ] : guideCards(GUIDE)));
}
