/** Tabs, following the WAI-ARIA pattern with a roving tabindex. */
import { $ } from './dom.js';

const TABS = ['data', 'entries', 'insights', 'ask', 'plan', 'story'];

let opened = () => {};

export const openPanel = () => $('.panel:not([hidden])');
export const openTab = () => openPanel().id.replace('panel-', '');

export function showTab(name, { focus = false } = {}) {
  for (const tab of document.querySelectorAll('[role="tab"]')) {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(selected));
    // Only the selected tab is in the tab order; arrow keys move between them.
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  }
  for (const n of TABS) $(`#panel-${n}`).hidden = n !== name;
  opened(name);
}

/** Left/Right cycle, Home/End jump - the behaviour a screen-reader user expects. */
function onKeydown(ev) {
  const current = TABS.indexOf(ev.currentTarget.dataset.tab);
  const target = {
    ArrowRight: (current + 1) % TABS.length,
    ArrowLeft: (current - 1 + TABS.length) % TABS.length,
    Home: 0,
    End: TABS.length - 1,
  }[ev.key];
  if (target === undefined) return;
  ev.preventDefault();
  showTab(TABS[target], { focus: true });
}

/** `onOpen` hears which tab is now showing. */
export function initTabs({ onOpen }) {
  opened = onOpen;
  for (const tab of document.querySelectorAll('[role="tab"]')) {
    tab.addEventListener('click', () => showTab(tab.dataset.tab));
    tab.addEventListener('keydown', onKeydown);
  }
}
