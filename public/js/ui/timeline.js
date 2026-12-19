/** The Your year tab: headline counts, year map, monthly coverage and the timeline. */
import { $, el, day, setText } from './dom.js';
import { getState, togglePrivate } from '../store.js';
import { coverage, monthRuns } from '../summary.js';
import { renderRecords } from './records.js';
import { MONTHS } from '../../shared/limits.js';

const SOURCE_COLOURS = 6;

/** Counts per source in order of first appearance, so each source keeps its colour. */
function sourcesOf(entries) {
  const sources = new Map();
  for (const { source } of entries) {
    const known = sources.get(source) ?? { slot: sources.size < SOURCE_COLOURS ? sources.size : 'other', count: 0 };
    known.count += 1;
    sources.set(source, known);
  }
  return sources;
}

/** Records such as "Meetings: 19 | Focus blocks: 2" read better as separate facts. */
function facts(text) {
  const parts = text.split(/ [|·] /);
  return parts.length > 1 ? parts.map((part) => el('span', 'fact', part)) : [text];
}

function entryRow(entry, slot, onPrivacyChange) {
  const toggle = el('input', 'switch');
  toggle.type = 'checkbox';
  toggle.checked = entry.private;
  toggle.setAttribute('aria-label', `Keep the ${entry.source} entry from ${day(entry.date)} private`);

  const row = el('tr', entry.private ? 'is-private' : '',
    el('td', 'when', day(entry.date)),
    el('td', null, el('span', `tag src-${slot}`, entry.source)),
    el('td', 'what', ...facts(entry.text)),
    el('td', null, toggle));
  row.dataset.id = entry.id;

  // Update this row only: rebuilding the table would be O(n) and would lose keyboard focus.
  toggle.addEventListener('change', () => {
    togglePrivate(entry.id);
    row.classList.toggle('is-private', toggle.checked);
    renderStats();
    onPrivacyChange();
  });
  return row;
}

function renderStats() {
  const { entries } = getState();
  const distinct = (pick) => new Set(entries.map(pick)).size;
  setText('#statEntries', entries.length);
  setText('#statSources', distinct((e) => e.source));
  setText('#statMonths', distinct((e) => e.date.slice(0, 7)));
  setText('#statPrivate', entries.filter((e) => e.private).length);
}

const monthName = (key) => MONTHS[Number(key.slice(5)) - 1];

function renderCoverage(entries, months) {
  const counts = months.map((m) => m.count);
  const most = Math.max(...counts);
  const least = Math.min(...counts);
  setText('#coverageTotal', entries.length);
  setText('#coverageSpan', `${months.length} ${months.length === 1 ? 'month' : 'months'}`);

  $('#coverageChart').replaceChildren(...months.map(({ key, count }) => {
    const bar = el('i');
    bar.style.height = `${(count / most) * 100}%`;
    return el('div', count === most ? 'col peak' : 'col',
      el('span', 'tip', `${monthName(key)}: ${count} ${count === 1 ? 'entry' : 'entries'}`),
      el('div', 'track', bar),
      el('span', 'tick', monthName(key)[0]));
  }));

  const thinnest = months.filter((m) => m.count === least).map((m) => monthName(m.key)).join(', ');
  setText('#coverageNote', !months.length ? 'Add entries to see which months are covered.'
    : least >= most / 2 ? `Well covered: ${least === most ? most : `${least} to ${most}`} entries in every month.`
    : `Fewest in ${thinnest}, so expect more cautious conclusions there.`);
}

/** One row per source, with a pill for each unbroken run of months it covers. */
function renderYearMap(entries, sources, months) {
  const keys = months.map((m) => m.key);
  const rows = [...sources].sort(([, a], [, b]) => b.count - a.count).slice(0, SOURCE_COLOURS);
  const map = $('#yearMap');
  map.style.setProperty('--months', Math.max(keys.length, 1));

  map.replaceChildren(
    el('div', 'map-row map-head', el('span', null, 'Source'), el('div', 'map-track', ...keys.map((key) => el('span', null, monthName(key))))),
    ...rows.map(([name, { slot, count }]) => {
      const runs = monthRuns(entries.filter((e) => e.source === name), keys).map(({ start, end, count: n }) => {
        const pill = el('span', `run src-${slot}`, el('b', null, String(n)), end - start > 2 ? 'entries' : null);
        pill.style.gridColumn = `${start + 1} / ${end + 1}`;
        return pill;
      });
      return el('div', 'map-row',
        el('span', 'map-label', name, el('small', null, ` ${count} in total`)),
        el('div', 'map-track', ...runs));
    }));
}

export function renderEntries({ onPrivacyChange }) {
  const { entries } = getState();
  const sources = sourcesOf(entries);
  const months = coverage(entries);
  $('#entryBody').replaceChildren(...entries.map((e) => entryRow(e, sources.get(e.source).slot, onPrivacyChange)));
  renderStats();
  renderCoverage(entries, months);
  renderYearMap(entries, sources, months);
  renderRecords(entries);
}
