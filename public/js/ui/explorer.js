/** "Look inside each source": the numbers and latest entries of whichever source is chosen. */
import { $, counter, day, el } from './dom.js';
import { format, lineChart, monthColumns, monthName } from './charts.js';
import { animate } from './motion.js';
import { getState } from '../store.js';
import { byMonth, coverage, entriesBySource, mean, measures, pairOnOneAxis, sourcesOf, within } from '../summary.js';

const LATEST = 4;
const MAX_CHARTS = 3;

let chosen = null;

const headline = (value, text, ...note) => el('p', 'headline', el('strong', null, counter(value)), text, el('span', 'change', ...note));

function pairPanel(pair, months) {
  const lines = pair.map((m) => ({ ...m, values: byMonth(m.points, mean).filter((v) => months.includes(v.key)) }));
  const [first, second] = lines;
  return el('section', 'panel-inset wide-chart',
    el('h4', null, `${first.label} and ${second.label.toLowerCase()}`),
    lineChart(lines, months),
    el('ul', 'legend', ...lines.map((l, i) => el('li', `key-${i}`, `${l.label} `,
      el('b', null, counter(format(mean(l.values.map((v) => v.value)), l.unit)), ' on average')))));
}

function measurePanel(measure, months, slot) {
  const values = new Map(byMonth(measure.points, mean).map((v) => [v.key, v.value]));
  const { chart, top, highest } = monthColumns(measure.label, values, months, { unit: measure.unit, slot });
  return el('section', 'panel-inset', el('h4', null, measure.label),
    headline(format(mean([...values.values()]), measure.unit), 'on average', `Highest in ${monthName(top)}: `, counter(format(highest, measure.unit))), chart);
}

/** Sources made of words rather than numbers, such as a journal, show how often they were kept. */
function countPanel(entries, months, slot) {
  const counts = new Map(coverage(entries).map((m) => [m.key, m.count]));
  const { chart, top } = monthColumns('Entries', counts, months, { slot });
  return el('section', 'panel-inset', el('h4', null, 'How often you wrote'),
    headline(entries.length, 'entries in all', `Most in ${monthName(top)}`), chart);
}

const latestPanel = (entries) => el('section', 'panel-inset', el('h4', null, 'Latest entries'),
  el('ul', 'latest', ...entries.slice(-LATEST).reverse().map((e) => el('li', null,
    el('span', 'when', day(e.date)), el('span', null, e.text.replaceAll(' | ', ', '))))));

function draw() {
  const all = getState().entries;
  const sources = sourcesOf(all);
  const bySource = entriesBySource(all);
  if (!sources.has(chosen)) {
    // Start on a source that has numbers to show, if there is one.
    chosen = [...sources.keys()].find((name) => pairOnOneAxis(measures(bySource.get(name))).length)
      ?? measures(all)[0]?.source ?? sources.keys().next().value;
  }

  $('#sourceTabs').replaceChildren(...[...sources].map(([name, { slot, count }]) => {
    const button = el('button', `filter from src-${slot}`, name, el('b', null, counter(count)));
    button.type = 'button';
    button.setAttribute('aria-pressed', String(name === chosen));
    button.addEventListener('click', () => choose(name));
    return button;
  }));
  if (!all.length) { $('#sourceView').replaceChildren(); return; }

  const entries = bySource.get(chosen);
  const { slot } = sources.get(chosen);
  const months = coverage(all).map((m) => m.key);
  const charted = within(entries, months);   // a source can end before the months on show begin
  const found = measures(charted);
  const pair = pairOnOneAxis(found);
  const single = found.filter((m) => !pair.includes(m)).slice(0, MAX_CHARTS);
  $('#sourceView').replaceChildren(
    ...(pair.length ? [pairPanel(pair, months)] : []),
    ...single.map((m) => measurePanel(m, months, slot)),
    ...(found.length || !charted.length ? [] : [countPanel(charted, months, slot)]),
    latestPanel(entries));
}

function choose(name) {
  chosen = name;
  draw();
  $('#sourceTabs [aria-pressed=true]').focus();   // the buttons were redrawn
  animate($('#sourceView'));
}

export const renderExplorer = draw;
