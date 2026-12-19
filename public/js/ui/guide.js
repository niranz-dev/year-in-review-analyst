/** What a tab shows before its first result: a plain description of what will appear there. */
import { el, icon } from './dom.js';

export const guideCards = (items) => items.map(({ icon: name, title, text }) => el('article', 'card guide',
  el('span', 'guide-icon', icon(name)), el('h4', null, title), el('p', 'body', text)));
