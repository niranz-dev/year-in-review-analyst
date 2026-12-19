/** Charts for the numbers in the user's own records, drawn as plain SVG and HTML. */
import { el, svg } from './dom.js';
import { MONTHS } from '../../shared/limits.js';
import { mean } from '../summary.js';

const NUMBER = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
export const format = (value, unit = '') => `${NUMBER.format(value)}${unit && ` ${unit}`}`;
export const monthName = (key) => MONTHS[Number(key.slice(5, 7)) - 1];

const PHONE = '(max-width: 759px)';

/** A line chart is drawn close to its real size, so its labels stay readable on a phone. */
const chartSize = () => (window.matchMedia(PHONE).matches ? { width: 340, height: 210 } : { width: 720, height: 270 });

/** Turning a phone or resizing the window can call for the other size. */
export const onChartSizeChange = (redraw) => window.matchMedia(PHONE).addEventListener('change', redraw);

const EDGE = { top: 38, right: 18, bottom: 30, left: 34 };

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

/** The highest value, the first one if several share it. Undefined for an empty list. */
const highestOf = (values) => values.reduce((best, v) => (best && best.value >= v.value ? best : v), undefined);

function bubble(x, y, text, chartWidth) {
  const width = text.length * 7.4 + 22;
  const left = Math.min(Math.max(x - width / 2, 0), chartWidth - width);
  return svg('g', { class: 'bubble' },
    svg('rect', { x: left, y: y - 34, width, height: 24, rx: 8 }),
    svg('text', { x: left + width / 2, y: y - 18, 'text-anchor': 'middle' }, text));
}

/** `lines` are {label, unit, values: [{key, value}]} sharing one unit; `months` sets the x axis. */
export function lineChart(lines, months) {
  const { width, height } = chartSize();
  const steps = axisSteps(Math.max(...lines.flatMap((l) => l.values.map((v) => v.value))));
  const x = (i) => EDGE.left + (i * (width - EDGE.left - EDGE.right)) / Math.max(months.length - 1, 1);
  const y = (value) => height - EDGE.bottom - (value / steps.at(-1)) * (height - EDGE.top - EDGE.bottom);
  const position = new Map(months.map((key, i) => [key, i]));
  const dots = lines.map((l) => l.values.map((v) => [x(position.get(v.key)), y(v.value)]));

  const grid = steps.map((value) => svg('g', { class: 'grid' },
    svg('line', { x1: EDGE.left, x2: width - EDGE.right, y1: y(value), y2: y(value) }),
    svg('text', { x: EDGE.left - 8, y: y(value) + 4, 'text-anchor': 'end' }, format(value))));
  const labels = months.map((key, i) => svg('text', { class: 'month', x: x(i), y: height - 6, 'text-anchor': 'middle' }, monthName(key)[0]));
  const paths = dots.map((line, i) => svg('path', { class: `line line-${i}`, d: smoothPath(line), pathLength: 1 }));

  // One full-height target for each month, so the values are easy to reach with a pointer.
  const slot = months.length > 1 ? x(1) - x(0) : width;
  const byMonth = lines.map((l) => new Map(l.values.map((v) => [v.key, v])));
  const targets = months.map((key, i) => {
    const values = byMonth.map((line) => line.get(key));
    const marks = values.flatMap((v, n) => (v ? [svg('circle', { class: `dot dot-${n}`, cx: x(i), cy: y(v.value), r: 5 })] : []));
    const text = `${monthName(key)}: ${values.map((v) => (v ? format(v.value) : '–')).join(' / ')}`;
    const highest = Math.max(...values.map((v) => v?.value ?? 0));
    return svg('g', { class: 'target' },
      svg('rect', { x: x(i) - slot / 2, y: 0, width: slot, height }), ...marks, bubble(x(i), y(highest), text, width));
  });

  // At rest, call out the highest point of the first measure.
  const top = highestOf(lines[0].values);
  const callout = top && svg('g', { class: 'callout-mark' },
    svg('circle', { class: 'dot dot-0', cx: x(position.get(top.key)), cy: y(top.value), r: 5 }),
    bubble(x(position.get(top.key)), y(top.value), `${format(top.value)} in ${monthName(top.key)}`, width));

  const summary = lines.map((l) => `${l.label} averaged ${format(mean(l.values.map((v) => v.value)), l.unit)}`).join('. ');
  return svg('svg', { class: 'line-chart', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${summary}.` },
    ...grid, ...labels, ...paths, ...(callout ? [callout] : []), ...targets);
}

/** One column for each month, with the highest picked out. `values` is a Map of month to number. */
export function monthColumns(label, values, months, { unit = '', slot = 0 } = {}) {
  const highest = Math.max(...months.map((key) => values.get(key) ?? 0));
  const top = months.find((key) => values.get(key) === highest);
  const columns = months.map((key) => {
    const value = values.get(key) ?? 0;
    const bar = el('i');
    bar.style.height = `${highest ? (value / highest) * 100 : 0}%`;
    return el('div', key === top ? 'col peak' : 'col',
      el('span', 'tip', `${monthName(key)}: ${format(value, unit)}`),
      el('div', 'track', bar),
      el('span', 'tick', months.length > 8 ? monthName(key)[0] : monthName(key)));
  });
  const chart = el('div', `bars by-source src-${slot}`, ...columns);
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', `${label} by month. Highest in ${monthName(top)}, at ${format(highest, unit)}.`);
  return { chart, top, highest };
}
