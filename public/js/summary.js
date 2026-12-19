/** Pure summaries of the timeline: how much is there, and how it is spread over the year. */
import { oncePerList } from '../shared/once-per-list.js';

const pad = (n) => String(n).padStart(2, '0');
const monthOf = ({ date }) => date.slice(0, 7);

export const SOURCE_COLOURS = 6;

/** Entry counts for each source in order of first appearance, so a source keeps its colour. */
export const sourcesOf = oncePerList((entries) => {
  const sources = new Map();
  for (const { source } of entries) {
    const known = sources.get(source) ?? { slot: sources.size < SOURCE_COLOURS ? sources.size : 'other', count: 0 };
    known.count += 1;
    sources.set(source, known);
  }
  return sources;
});

/** The entries of each source, as a Map of name to entries. */
export const entriesBySource = oncePerList((entries) => Map.groupBy(entries, (e) => e.source));

/** Entry counts for each month from the first entry to the last, gaps included. At most 12. */
export const coverage = oncePerList((entries) => {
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
});

/** Entries under each month key, in order, so a month without any shows as a gap. */
export function groupByMonth(entries, monthKeys) {
  const months = Map.groupBy(entries, monthOf);
  return monthKeys.map((key) => ({ key, entries: months.get(key) ?? [] }));
}

/** The part of a list that falls in the months on show, for lists that go back further than that. */
export const within = (entries, monthKeys) => groupByMonth(entries, monthKeys).flatMap((month) => month.entries);

/** Unbroken runs of months with entries, as {start, end, count}; end is exclusive. */
export function monthRuns(entries, monthKeys) {
  const runs = [];
  groupByMonth(entries, monthKeys).forEach(({ entries: found }, i) => {
    const count = found.length;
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
export const measures = oncePerList((entries) => {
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
});

/** The first two measures that can honestly share one axis: the same unit, such as "a week". */
export function pairOnOneAxis(found) {
  for (const first of found) {
    const second = found.find((m) => m !== first && m.unit && m.unit === first.unit);
    if (second) return [first, second];
  }
  return [];
}

/** Values combined by month, as {key, value}. */
export function byMonth(points, combine) {
  return [...Map.groupBy(points, monthOf)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => ({ key, value: combine(group.map((point) => point.value)) }));
}

export const mean = (values) => values.reduce((total, v) => total + v, 0) / values.length;
