/** Pure summaries of the timeline: how much is there, and how it is spread over the year. */

const pad = (n) => String(n).padStart(2, '0');

/** Entry counts for each month from the first entry to the last, gaps included. At most 12. */
export function coverage(entries) {
  const counts = new Map();
  for (const { date } of entries) {
    const key = date.slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const keys = [...counts.keys()].sort();
  if (!keys.length) return [];
  const index = (key) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5)) - 1;
  const last = index(keys.at(-1));
  const first = Math.max(index(keys[0]), last - 11);
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const month = first + i;
    const key = `${Math.floor(month / 12)}-${pad((month % 12) + 1)}`;
    return { key, count: counts.get(key) ?? 0 };
  });
}

/** Unbroken runs of months with entries, as {start, end, count}; end is exclusive. */
export function monthRuns(entries, monthKeys) {
  const runs = [];
  monthKeys.forEach((key, i) => {
    const count = entries.filter((e) => e.date.startsWith(key)).length;
    if (!count) return;
    const previous = runs.at(-1);
    if (previous?.end === i) {
      previous.end = i + 1;
      previous.count += count;
    } else {
      runs.push({ start: i, end: i + 1, count });
    }
  });
  return runs;
}

/** One line on how much of the year is covered, so thin data sets expectations early. */
export function describe(entries) {
  const months = new Set(entries.map((e) => e.date.slice(0, 7))).size;
  if (months >= 6) return `${months} months covered.`;
  return `Only ${months} ${months === 1 ? 'month' : 'months'} covered, so expect cautious conclusions.`;
}

/* ---------- numbers found in the user's own records ---------- */

const FACT = /^([^:]{2,40}):\s*[₹$€£]?\s*(-?\d[\d,]*(?:\.\d+)?)\s*(\D{0,20})$/;
const NOT_A_MEASURE = /\b(id|no|number|code|phone|zip|pin|year)\b/i;
const MIN_POINTS = 3;

/**
 * Measures recorded at least three times, such as "Meetings: 19 a week". Values only join one
 * measure when source, name and unit all match, so minutes are never mixed with hours.
 */
export function measures(entries) {
  const found = new Map();
  for (const { source, date, text } of entries) {
    for (const part of text.split(' | ')) {
      const [, label, number, unit] = FACT.exec(part) ?? [];
      if (!label || NOT_A_MEASURE.test(label)) continue;
      const key = JSON.stringify([source, label, unit]);
      if (!found.has(key)) found.set(key, { source, label, unit, points: [] });
      found.get(key).points.push({ date, value: Number(number.replaceAll(',', '')) });
    }
  }
  return [...found.values()]
    .filter(({ points }) => points.length >= MIN_POINTS)
    .flatMap((measure) => {
      const { points } = measure;
      if (points.every((p) => p.value >= 0)) return [measure];
      // Bank exports write spending as negative. A mix of signs has no honest single bar.
      if (points.every((p) => p.value <= 0)) return [{ ...measure, points: points.map((p) => ({ ...p, value: -p.value })) }];
      return [];
    })
    .sort((a, b) => b.points.length - a.points.length);
}

const peak = ({ points }) => Math.max(...points.map((p) => p.value));

/** Lines only share an axis when neither would be flattened by the other. */
const MAX_AXIS_RATIO = 12;

/** Choose what to draw: up to two measures that can share an axis, then one from elsewhere. */
export function chooseCharts(found) {
  const [first] = found;
  if (!first) return { lines: [], bars: null };
  const sharesAxis = (other) => {
    const ratio = peak(first) / peak(other);
    return ratio <= MAX_AXIS_RATIO && ratio >= 1 / MAX_AXIS_RATIO;
  };
  const second = found.find((m) => m !== first && m.source === first.source && sharesAxis(m));
  const lines = second ? [first, second] : [first];
  const bars = found.find((m) => m.source !== first.source) ?? found.find((m) => !lines.includes(m)) ?? null;
  return { lines, bars };
}

/** Values combined by month, as {key, value}. */
export function byMonth(points, combine) {
  const months = new Map();
  for (const { date, value } of points) {
    const key = date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), value]);
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => ({ key, value: combine(values) }));
}

export const sum = (values) => values.reduce((total, v) => total + v, 0);
export const mean = (values) => sum(values) / values.length;
