/** How cited entries are shown: in full on an insight, as compact chips elsewhere. */
import { el, day } from './dom.js';

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function evidenceList(entries) {
  return el('ul', 'evidence', ...entries.map((e) => el('li', null,
    el('span', 'when', day(e.date)),
    el('span', null, e.text.replaceAll(' | ', ', '), e.private ? el('span', 'muted', ' (private)') : null))));
}

export function evidenceChips(entries) {
  return el('div', 'chips', ...entries.map((e) => {
    const chip = el('span', 'tag', `${day(e.date)} · ${e.source}`);
    chip.title = e.text;
    return chip;
  }));
}
