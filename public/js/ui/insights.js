/** The Insights tab: headline counts, the energy chart and one card per conclusion. */
import { monthName } from './charts.js';
import { $, counter, el, icon, setCount } from './dom.js';
import { citedEntries, getState } from '../store.js';
import { evidenceList, plural } from './evidence.js';
import { guideCards } from './guide.js';
import { coverage, groupByMonth, sourcesOf } from '../summary.js';

const signed = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const kindName = (kind) => capital(kind.replace('-', ' '));

const KIND_ICONS = { pattern: 'spark', 'turning-point': 'flag', 'blind-spot': 'alert' };

function renderInsightStats() {
  const { insights, rejected } = getState();
  const done = rejected !== null;
  setCount('#statInsights', done ? insights.length : '–');
  setCount('#statHigh', done ? insights.filter((i) => i.confidence === 'high').length : '–');
  setCount('#statThin', done ? insights.filter((i) => i.thinEvidence).length : '–');
  setCount('#statRejected', done ? rejected : '–');
}

const GUIDE = [
  { icon: 'spark', title: 'Patterns', text: 'What keeps repeating across the year, such as what tends to happen before a hard month.' },
  { icon: 'flag', title: 'Turning points', text: 'The decisions and events after which the year changed direction.' },
  { icon: 'alert', title: 'Blind spots', text: 'What your entries show that you may not have noticed yourself.' },
];

/* ---------------- energy chart ---------------- */

/** One month, drawn up from the zero line if it gave energy and down if it took it. */
function energyColumn(month, scale, isPeak) {
  const bar = el('i');
  bar.style.height = `${(Math.abs(month.score) / scale) * 100}%`;
  return el('div', isPeak ? 'col peak' : 'col',
    el('span', 'tip', `${month.month} ${signed(month.score)}: ${month.note}`),
    el('div', 'track up', month.score > 0 ? bar : null),
    el('div', 'track down', month.score < 0 ? bar : null),
    el('span', 'tick', month.month));
}

function extreme(className, label, months) {
  return el('div', `extreme ${className}`,
    el('span', null, label),
    el('strong', null, `${months.map((m) => m.month).join(', ')} `, counter(signed(months[0].score))),
    ...months.slice(0, 2).map((m) => el('p', null, m.note)));
}

/** The same numbers as a table, with every reason readable without hovering. */
function energyTable(energy) {
  const head = el('tr', null, ...['Month', 'Energy', 'Reason'].map((text) => {
    const th = el('th', null, text);
    th.scope = 'col';
    return th;
  }));
  return el('details', null, el('summary', null, 'All months and reasons'),
    el('table', null, el('thead', null, head),
      el('tbody', null, ...energy.map((m) => el('tr', null,
        el('td', null, m.month), el('td', null, signed(m.score)), el('td', null, m.note))))));
}

export function renderEnergy() {
  const { energy } = getState();
  $('#energyCard').hidden = !energy.length;
  if (!energy.length) return;
  const scores = energy.map((m) => m.score);
  const high = Math.max(...scores);
  const low = Math.min(...scores);
  const scale = Math.max(high, -low, 1);
  const best = energy.filter((m) => m.score === high);
  const hardest = energy.filter((m) => m.score === low);

  const chart = el('div', 'bars', ...energy.map((m) => energyColumn(m, scale, m.score === high || m.score === low)));
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', `Energy by month. Highest: ${best.map((m) => m.month).join(', ')}. `
    + `Lowest: ${hardest.map((m) => m.month).join(', ')}. The table below has every month.`);

  $('#energyBody').replaceChildren(el('div', 'energy', chart,
    el('div', 'extremes', extreme('best', 'Highest energy', best), extreme('hardest', 'Lowest energy', hardest)),
    energyTable(energy)));
}

/* ---------------- conclusions ---------------- */

/** An inline form rather than window.prompt(), which blocks the page and cannot be labelled. */
function challengeForm(insight, trigger, onSubmit) {
  const box = el('textarea');
  box.id = `objection-${insight.id}`;
  box.rows = 3;
  const label = el('label', 'label', 'What did this get wrong?');
  label.htmlFor = box.id;
  const send = el('button', 'primary', 'Rethink it');
  const cancel = el('button', 'ghost', 'Cancel');
  cancel.type = 'button';

  const form = el('form', null, label, box, el('div', 'card-actions', send, cancel));
  const close = () => {
    form.remove();
    trigger.hidden = false;
    trigger.focus();
  };
  cancel.addEventListener('click', close);
  form.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const objection = box.value.trim();
    if (!objection) { box.focus(); return; }
    send.disabled = true;
    send.textContent = 'Rethinking…';
    onSubmit(objection);
  });
  return { form, focus: () => box.focus() };
}

/** One cell for each month of the year, lit in the colour of the source the evidence came from. */
function yearStrip(evidence) {
  const { entries } = getState();
  const sources = sourcesOf(entries);
  const months = groupByMonth(evidence, coverage(entries).map((m) => m.key));
  const strip = el('div', 'year-strip', ...months.map(({ key, entries: found }) => el('div', found.length ? 'cell lit' : 'cell',
    el('div', 'cell-box', ...found.map((e) => el('i', `src-${sources.get(e.source).slot}`))),
    el('span', 'tick', monthName(key)[0]))));
  strip.setAttribute('role', 'img');
  const lit = months.filter((m) => m.entries.length).map((m) => monthName(m.key));
  strip.setAttribute('aria-label', lit.length ? `Months with evidence: ${lit.join(', ')}.` : 'This evidence is older than the months shown.');
  return strip;
}

function claimPanel(insight, challenge) {
  return el('div', 'claim',
    el('div', 'claim-top',
      el('span', 'kind', el('span', 'kind-icon', icon(KIND_ICONS[insight.kind])), kindName(insight.kind)),
      confidence(insight.confidence)),
    el('h4', null, insight.title),
    el('p', 'body', insight.detail),
    ...insight.revisions.map((r) => el('p', 'callout good',
      el('b', null, 'Revised. '), `You said “${r.objection.replace(/[.\s]+$/, '')}”. ${r.whatChanged}`)),
    el('div', 'card-actions', challenge));
}

function proofPanel(insight) {
  const evidence = citedEntries(insight.evidenceIds);
  return el('div', 'proof',
    el('p', 'proof-title', 'The proof: ', counter(plural(evidence.length, 'entry', 'entries'))),
    yearStrip(evidence),
    insight.thinEvidence ? el('p', 'callout', el('b', null, 'Thin evidence. '), insight.thinEvidence) : null,
    evidenceList(evidence));
}

/** The conclusion on one side and its proof on the other, so neither is read without the other. */
function insightCard(insight, onChallenge) {
  const challenge = el('button', null, 'I disagree with this');
  challenge.type = 'button';
  const claim = claimPanel(insight, challenge);
  challenge.addEventListener('click', () => {
    const { form, focus } = challengeForm(insight, challenge, (text) => onChallenge(insight, text));
    challenge.hidden = true;
    claim.append(form);
    focus();
  });
  return el('article', `insight kind-${insight.kind}`, claim, proofPanel(insight));
}

const confidence = (level) => el('span', `conf ${level}`, el('span', null, el('i'), el('i'), el('i')), `${capital(level)} confidence`);

/** The strongest conclusions, on the Overview. Each opens the Insights tab, where the proof is. */
export function renderFindings({ onOpen }) {
  const strength = { high: 0, medium: 1, low: 2 };
  const top = [...getState().insights].sort((a, b) => strength[a.confidence] - strength[b.confidence]).slice(0, 3);
  $('#findings').hidden = !top.length;
  $('#findingList').replaceChildren(...top.map((insight) => {
    const button = el('button', 'finding', el('span', `tag kind-${insight.kind}`, kindName(insight.kind)),
      el('b', null, insight.title), confidence(insight.confidence));
    button.type = 'button';
    button.addEventListener('click', onOpen);
    return el('li', null, button);
  }));
}

export function renderInsights({ onChallenge }) {
  const { insights } = getState();
  $('#insightList').replaceChildren(...(insights.length ? insights.map((i) => insightCard(i, onChallenge)) : guideCards(GUIDE)));
  renderInsightStats();
}
