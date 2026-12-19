/** The top of the Your year tab: headline counts, sources, monthly coverage and charts. */
import { $, counter, el, setCount, setText } from './dom.js';
import { getState } from '../store.js';
import { coverage, entriesBySource, monthRuns, SOURCE_COLOURS, sourcesOf } from '../summary.js';
import { renderExplorer } from './explorer.js';
import { MONTHS } from '../../shared/limits.js';

function renderStats() {
  const { entries } = getState();
  const distinct = (pick) => new Set(entries.map(pick)).size;
  setCount('#statEntries', entries.length);
  setCount('#statSources', distinct((e) => e.source));
  setCount('#statMonths', distinct((e) => e.date.slice(0, 7)));
  setCount('#statPrivate', entries.filter((e) => e.private).length);
}

const monthName = (key) => MONTHS[Number(key.slice(5)) - 1];

function renderCoverage(entries, months) {
  const counts = months.map((m) => m.count);
  const most = Math.max(...counts);
  const least = Math.min(...counts);
  setCount('#coverageTotal', entries.length);
  setCount('#coverageSpan', `${months.length} ${months.length === 1 ? 'month' : 'months'}`);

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
    : least >= most / 2 ? `Well covered: ${least === most ? most : `${least} to ${most}`} entries in every month. More entries mean firmer conclusions.`
    : `Fewest in ${thinnest}, so expect more cautious conclusions there.`);
}

/** One row per source, with a pill for each unbroken run of months it covers. */
function renderYearMap(entries, sources, months) {
  const keys = months.map((m) => m.key);
  const bySource = entriesBySource(entries);
  const rows = [...sources].sort(([, a], [, b]) => b.count - a.count).slice(0, SOURCE_COLOURS);
  const map = $('#yearMap');
  map.style.setProperty('--months', Math.max(keys.length, 1));

  map.replaceChildren(
    el('div', 'map-row map-head', el('span', null, 'Source'), el('div', 'map-track', ...keys.map((key) => el('span', null, monthName(key))))),
    ...rows.map(([name, { slot, count }]) => {
      const runs = monthRuns(bySource.get(name), keys).map(({ start, end, count: n }) => {
        const pill = el('span', `run src-${slot}`, el('b', null, counter(n)), end - start > 2 ? 'entries' : null);
        pill.style.gridColumn = `${start + 1} / ${end + 1}`;
        return pill;
      });
      return el('div', 'map-row',
        el('span', 'map-label', name, el('small', null, ' ', counter(`${count} in total`))),
        el('div', 'map-track', ...runs));
    }));
}

export function renderOverview() {
  const { entries } = getState();
  const months = coverage(entries);
  renderStats();
  renderCoverage(entries, months);
  renderYearMap(entries, sourcesOf(entries), months);
  renderExplorer();
}
