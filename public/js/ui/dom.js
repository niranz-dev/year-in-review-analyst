/**
 * DOM helpers shared by every view. Children are appended as nodes or text, never parsed
 * as HTML, so content from a file or from the model cannot become markup.
 */
import { MONTHS } from '../../shared/limits.js';

export const $ = (sel) => document.querySelector(sel);

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
}

export function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** An icon from the sprite in index.html. Decorative: the text beside it carries the meaning. */
export const icon = (name) => svg('svg', { class: 'icon', 'aria-hidden': 'true' }, svg('use', { href: `#i-${name}` }));

/** "2026-03-14" becomes "14 Mar 2026". */
export function day(iso) {
  const [year, month, date] = iso.split('-').map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

export const setText = (sel, value) => { $(sel).textContent = value; };

/** A figure that counts up when it comes into view. motion.js does the moving. */
export const counter = (text) => el('span', 'count', String(text));
export const setCount = (sel, value) => $(sel).replaceChildren(counter(value));

/** A status line. `thinking` marks the wait while Gemini works. */
export function note(sel, text, { error = false, thinking = false } = {}) {
  const node = $(sel);
  node.textContent = text;
  node.classList.toggle('err', error);
  node.classList.toggle('thinking', thinking);
}

/** Action cards hold their label beside an arrow; plain buttons are all label. */
const labelNode = (button) => button.querySelector('.go-label') ?? button;
export const labelOf = (button) => labelNode(button).textContent;

export function setBusy(button, busy, label = 'Working…') {
  button.disabled = busy;
  button.setAttribute('aria-busy', String(busy));
  labelNode(button).textContent = label;
}

/** Placeholder cards for the seconds Gemini needs to answer. */
export function showSkeleton(sel, count) {
  const card = () => {
    const node = el('div', 'card skeleton', el('i'), el('i'), el('i'), el('i'));
    node.setAttribute('aria-hidden', 'true');
    return node;
  };
  $(sel).replaceChildren(...Array.from({ length: count }, card));
}
