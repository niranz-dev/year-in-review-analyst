/** Everything that was read: which files, which were skipped, each entry, and what is private. */
import { $, counter, day, el, icon, setCount, setText } from './dom.js';
import { plural } from './evidence.js';
import { getState, togglePrivate } from '../store.js';
import { sourcesOf } from '../summary.js';

const FIRST_ROWS = 10;
const ALL = Symbol('all');
const PRIVATE = Symbol('private');

let filter = ALL;          // ALL, PRIVATE or the name of a source
let expanded = false;
let privacyChanged = () => {};

/** Records such as "Meetings: 19 a week | Focus blocks: 2 a week" are shown as labelled values. */
function content(text) {
  const parts = text.split(' | ');
  if (parts.length === 1 && !/^[^:]{2,40}: [₹$€£-]?\d/.test(text)) return [text];
  return parts.map((part) => {
    const [, label, value] = /^([^:]{2,40}): (.+)$/s.exec(part) ?? [];
    return label ? el('span', 'fact', `${label} `, el('b', null, value)) : el('span', 'fact plain', part);
  });
}

function privacyButton(entry, row) {
  const button = el('button', 'privacy');
  button.type = 'button';
  const show = (isPrivate) => {
    button.setAttribute('aria-pressed', String(isPrivate));
    button.replaceChildren(...(isPrivate ? [icon('lock'), 'Private'] : ['Mark private']),
      el('span', 'sr-only', `: ${entry.source}, ${day(entry.date)}`));
    row.classList.toggle('is-private', isPrivate);
  };
  show(entry.private);
  // Only this row and the counts change: redrawing the table would lose keyboard focus.
  button.addEventListener('click', () => {
    togglePrivate(entry.id);
    show(getState().entries.find((e) => e.id === entry.id).private);
    drawFilters();
    privacyChanged();
  });
  return button;
}

function entryRow(entry, slot) {
  const row = el('tr', '',
    el('td', 'when', day(entry.date)),
    el('td', null, el('span', `tag src-${slot}`, entry.source)),
    el('td', 'what', ...content(entry.text)));
  row.append(el('td', null, privacyButton(entry, row)));
  return row;
}

function filterButton(label, count, value, className = '') {
  const button = el('button', `filter ${className}`, label, el('b', null, counter(count)));
  button.type = 'button';
  button.setAttribute('aria-pressed', String(filter === value));
  button.addEventListener('click', () => {
    filter = value;
    expanded = false;
    draw();
    $('#entryFilters [aria-pressed=true]').focus();   // the buttons were redrawn
  });
  return button;
}

function drawFilters() {
  const { entries } = getState();
  setCount('#statMarked', entries.filter((e) => e.private).length);
  $('#entryFilters').replaceChildren(
    filterButton('All', entries.length, ALL),
    ...[...sourcesOf(entries)].map(([name, { slot, count }]) => filterButton(name, count, name, `from src-${slot}`)),
    filterButton('Private', entries.filter((e) => e.private).length, PRIVATE));
}

function draw() {
  const { entries, skipped } = getState();
  const sources = sourcesOf(entries);
  if (typeof filter === 'string' && !sources.has(filter)) filter = ALL;
  const matching = entries.filter((e) => filter === ALL || (filter === PRIVATE ? e.private : e.source === filter));
  const visible = expanded ? matching : matching.slice(0, FIRST_ROWS);

  setCount('#statRead', entries.length);
  setCount('#statFiles', sources.size);
  setCount('#statSkipped', skipped.length);
  drawFilters();
  $('#skippedFiles').replaceChildren(...skipped.map(({ name, reason }) => el('li', null, icon('cross'), el('span', null, el('b', null, name), ` was not read: ${reason}.`))));
  $('#entryBody').replaceChildren(...visible.map((e) => entryRow(e, sources.get(e.source).slot)));
  $('#showAll').hidden = matching.length <= FIRST_ROWS;
  setText('#showAll', expanded ? 'Show fewer' : `Show all ${plural(matching.length, 'entry', 'entries')}`);
  $('#showAll').onclick = () => { expanded = !expanded; draw(); };
}

export function renderEntries({ onPrivacyChange }) {
  privacyChanged = onPrivacyChange;
  filter = ALL;
  expanded = false;
  draw();
}
