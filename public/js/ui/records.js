/** Two charts drawn from the numbers in the user's own records. Hidden when there are none. */
import { $, el, svg } from './dom.js';
import { MONTHS } from '../../shared/limits.js';
import { byMonth, chooseCharts, coverage, mean, measures, sum } from '../summary.js';

const NUMBER = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const format = (value, unit = '') => `${NUMBER.format(value)}${unit && ` ${unit}`}`;
const monthName = (key) => MONTHS[Number(key.slice(5, 7)) - 1];

const WIDTH = 460;
const HEIGHT = 210;
const EDGE = { top: 34, right: 18, bottom: 28, left: 34 };

/** Three even steps up to a round number at or above the highest value. */
function axisSteps(highest) {
  const rough = Math.max(highest, 1) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= rough);
  return [0, step, step * 2, step * 3];
}

/** A smooth path that passes through every point and never overshoots between them. */
const smoothPath = (dots) => dots.map(([x, y], i) => {
  if (!i) return `M${x},${y}`;
  const [px, py] = dots[i - 1];
  const middle = (px + x) / 2;
  return `C${middle},${py} ${middle},${y} ${x},${y}`;
}).join('');

function bubble(x, y, text) {
  const width = text.length * 7 + 20;
  const left = Math.min(Math.max(x - width / 2, 0), WIDTH - width);
  return svg('g', { class: 'bubble' },
    svg('rect', { x: left, y: y - 34, width, height: 24, rx: 8 }),
    svg('text', { x: left + width / 2, y: y - 18, 'text-anchor': 'middle' }, text));
}

function lineChart(lines, months) {
  const steps = axisSteps(Math.max(...lines.flatMap((l) => l.values.map((v) => v.value))));
  const x = (i) => EDGE.left + (i * (WIDTH - EDGE.left - EDGE.right)) / Math.max(months.length - 1, 1);
  const y = (value) => HEIGHT - EDGE.bottom - (value / steps.at(-1)) * (HEIGHT - EDGE.top - EDGE.bottom);
  const position = new Map(months.map((key, i) => [key, i]));
  const dots = lines.map((l) => l.values.map((v) => [x(position.get(v.key)), y(v.value)]));

  const grid = steps.map((value) => svg('g', { class: 'grid' },
    svg('line', { x1: EDGE.left, x2: WIDTH - EDGE.right, y1: y(value), y2: y(value) }),
    svg('text', { x: EDGE.left - 8, y: y(value) + 4, 'text-anchor': 'end' }, format(value))));
  const labels = months.map((key, i) => svg('text', { class: 'month', x: x(i), y: HEIGHT - 6, 'text-anchor': 'middle' }, monthName(key)[0]));
  const paths = dots.map((line, i) => svg('path', { class: `line line-${i}`, d: smoothPath(line) }));

  // One full-height target for each month, so the values are easy to reach with a pointer.
  const slot = months.length > 1 ? x(1) - x(0) : WIDTH;
  const targets = months.map((key, i) => {
    const values = lines.map((l) => l.values.find((v) => v.key === key));
    const marks = values.flatMap((v, n) => (v ? [svg('circle', { class: `dot dot-${n}`, cx: x(i), cy: y(v.value), r: 5 })] : []));
    const text = `${monthName(key)}: ${values.map((v) => (v ? format(v.value) : '–')).join(' / ')}`;
    const highest = Math.max(...values.map((v) => v?.value ?? 0));
    return svg('g', { class: 'target' },
      svg('rect', { x: x(i) - slot / 2, y: 0, width: slot, height: HEIGHT }), ...marks, bubble(x(i), y(highest), text));
  });

  // At rest, call out the highest point of the first measure.
  const top = lines[0].values.reduce((best, v) => (v.value > best.value ? v : best));
  const callout = svg('g', { class: 'callout-mark' },
    svg('circle', { class: 'dot dot-0', cx: x(position.get(top.key)), cy: y(top.value), r: 5 }),
    bubble(x(position.get(top.key)), y(top.value), `${format(top.value)} in ${monthName(top.key)}`));

  const summary = lines.map((l) => `${l.label} averaged ${format(mean(l.values.map((v) => v.value)), l.unit)}`).join('. ');
  return svg('svg', { class: 'line-chart', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img', 'aria-label': `${summary}.` },
    ...grid, ...labels, ...paths, callout, ...targets);
}

function change(values) {
  const [before, latest] = values.slice(-2).map((v) => v.value);
  if (!before || latest === undefined || latest === before) return null;
  const percent = Math.round(((latest - before) / before) * 100);
  return el('span', 'change', `${percent >= 0 ? '▲' : '▼'} ${Math.abs(percent)}% on ${monthName(values.at(-2).key)}`);
}

function drawLines(measuresToDraw) {
  const lines = measuresToDraw.map((m) => ({ ...m, values: byMonth(m.points, mean) }));
  const months = coverage(lines.flatMap((l) => l.points)).map((m) => m.key);
  for (const l of lines) l.values = l.values.filter((v) => months.includes(v.key));
  const [first] = lines;
  $('#linesCard').replaceChildren(
    el('h3', null, lines.map((l, i) => (i ? l.label.toLowerCase() : l.label)).join(' and ')),
    el('p', 'headline', el('strong', null, format(first.values.at(-1).value)),
      `${first.label.toLowerCase()} in ${monthName(first.values.at(-1).key)}`, change(first.values)),
    lineChart(lines, months),
    el('ul', 'legend', ...lines.map((l, i) => el('li', `key-${i}`, `${l.label} `,
      el('b', null, `avg ${format(mean(l.values.map((v) => v.value)), l.unit)}`)))));
}

function drawBars(measure) {
  const totals = new Map(byMonth(measure.points, sum).map((v) => [v.key, v.value]));
  const months = coverage(measure.points).map((m) => m.key);
  const highest = Math.max(...months.map((key) => totals.get(key) ?? 0));
  const columns = months.map((key) => {
    const value = totals.get(key) ?? 0;
    const bar = el('i');
    bar.style.height = `${highest ? (value / highest) * 100 : 0}%`;
    return el('div', value === highest ? 'col peak' : 'col',
      el('span', 'tip', `${monthName(key)}: ${format(value, measure.unit)}`),
      el('div', 'track', bar),
      el('span', 'tick', monthName(key)));
  });
  const top = monthName(months.find((key) => totals.get(key) === highest));
  const bars = el('div', 'bars warm', ...columns);
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', `${measure.label} by month. Highest in ${top}.`);
  $('#barsCard').replaceChildren(
    el('h3', null, measure.label),
    el('p', 'headline', el('strong', null, format(sum([...totals.values()]), measure.unit)), 'in total',
      el('span', 'change', `Peak in ${top}`)),
    bars);
}

export function renderRecords(entries) {
  const { lines, bars } = chooseCharts(measures(entries));
  $('#records').hidden = !lines.length;
  $('#barsCard').hidden = !bars;
  if (lines.length) drawLines(lines);
  if (bars) drawBars(bars);
}
