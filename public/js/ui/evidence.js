/** How cited entries are shown: in full beside an insight, as compact chips elsewhere. */
import { day, el, icon } from './dom.js';
import { getState } from '../store.js';
import { sourcesOf } from '../summary.js';

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Records such as "Meetings: 19 a week | Focus blocks: 2 a week" are shown as labelled values. */
export function entryText(text) {
  const parts = text.split(' | ');
  if (parts.length === 1 && !/^[^:]{2,40}: [₹$€£-]?\d/.test(text)) return [text];
  return parts.map((part) => {
    const [, label, value] = /^([^:]{2,40}): (.+)$/s.exec(part) ?? [];
    return label ? el('span', 'fact', `${label} `, el('b', null, value)) : el('span', 'fact plain', part);
  });
}

/** A small timeline: when, which source, and what the entry says. */
export function evidenceList(entries) {
  const sources = sourcesOf(getState().entries);
  return el('ul', 'evidence', ...entries.map((e) => el('li', `src-${sources.get(e.source).slot}`,
    el('div', 'evidence-from', el('b', null, day(e.date)), el('span', null, e.source)),
    el('div', null, ...entryText(e.text), e.private ? el('span', 'private-mark', icon('lock'), 'Private') : null))));
}

export function evidenceChips(entries) {
  return el('div', 'chips', ...entries.map((e) => {
    const chip = el('span', 'tag', `${day(e.date)} · ${e.source}`);
    chip.title = e.text;
    return chip;
  }));
}
