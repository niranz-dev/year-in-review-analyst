/**
 * The first-visit tour. It points at one control at a time and says what it is for. The page
 * stays usable underneath, so the tour never stands between someone and the app.
 */
import { $, el, setText } from './dom.js';
import { showTab } from './tabs.js';

export const STOPS = [
  { at: '#dataChoice', title: 'Demo data or your data', text: 'Demo data is a made-up year, ready to explore. Your data shows what you upload. The two are kept apart.' },
  { at: '#uploadButton', title: 'Upload your year', text: 'Add notes, spreadsheets, calendars or logs. You see how each file should look, and there are samples to try in one click.' },
  { at: '#tab-entries', title: 'Entries', text: 'Everything that was read, line by line. Mark an entry private and it stays out of the story you share.' },
  { at: '#tab-insights', title: 'Insights', text: 'Gemini finds patterns, turning points and blind spots, and shows the entries behind each one. If you disagree, it thinks again.' },
  { at: '#tab-ask', title: 'Ask anything', text: 'Type a question such as “Which months drained me most, and why?” The answer uses only your entries.' },
  { at: '#tab-plan', title: 'Year ahead', text: 'Turns the insights into a few realistic goals, with a first step for this week and what to stop doing.' },
  { at: '#tab-story', title: 'Share', text: 'Writes a short story of the year that you can copy and send. Anything marked private is left out.' },
  { at: '#aiStatus', title: 'The AI behind it', text: 'A green dot means Gemini is connected. Open this to choose a different model.' },
  { at: '#goInsights', tab: 'data', title: 'Start here', text: 'Press this and Gemini reads the whole year in about ten seconds. The “Try every feature” list ticks off what you have tried.' },
];

const PADDING = 6;    // between a control and the highlight around it
const GAP = 16;       // between the highlight and the card
const EDGE = 14;      // between the card and the side of the screen

let stop = 0;
let listeners;        // aborted when the tour ends
let ended = () => {};

const px = (n) => `${Math.round(n)}px`;

/** Highlight the control, and put the card below it, or above it when there is no room. */
function place() {
  const target = $(STOPS[stop].at).getBoundingClientRect();
  const card = $('#tour');
  Object.assign($('#tourSpot').style, {
    left: px(target.left - PADDING), top: px(target.top - PADDING),
    width: px(target.width + PADDING * 2), height: px(target.height + PADDING * 2),
  });
  const centred = target.left + (target.width - card.offsetWidth) / 2;
  const furthest = document.documentElement.clientWidth - card.offsetWidth - EDGE;
  const fitsBelow = target.bottom + GAP + card.offsetHeight < window.innerHeight;
  Object.assign(card.style, {
    left: px(Math.max(Math.min(centred, furthest), EDGE)),
    top: px(fitsBelow ? target.bottom + GAP : Math.max(target.top - GAP - card.offsetHeight, EDGE)),
  });
}

function show(index) {
  stop = index;
  const { at, tab, title, text } = STOPS[stop];
  if (tab) showTab(tab);
  setText('#tourCount', `${stop + 1} of ${STOPS.length}`);
  setText('#tourTitle', title);
  setText('#tourText', text);
  setText('#tourNext', stop === STOPS.length - 1 ? 'Start exploring' : 'Next');
  $('#tourBack').hidden = stop === 0;
  $('#tourSkip').hidden = stop === STOPS.length - 1;
  $('#tourDots').replaceChildren(...STOPS.map((_, i) => el('i', i <= stop ? 'seen' : null)));
  $(at).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  place();
}

function setOpen(open) {
  $('#tour').hidden = !open;
  $('#tourSpot').hidden = !open;
}

function end() {
  setOpen(false);
  listeners.abort();
  ended();
}

function endAndReturn() {
  end();
  $('#tourButton').focus({ preventScroll: true });
}

export function startTour() {
  listeners?.abort();
  listeners = new AbortController();
  const { signal } = listeners;
  window.addEventListener('resize', place, { signal });
  document.addEventListener('scroll', place, { signal, capture: true, passive: true });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') endAndReturn(); }, { signal });
  // Someone who presses the control being pointed at has got the idea.
  document.addEventListener('click', (ev) => { if ($(STOPS[stop].at).contains(ev.target)) end(); }, { signal });
  setOpen(true);
  show(0);
  $('#tourNext').focus({ preventScroll: true });
}

/** `onEnd` hears when the tour is finished or skipped. */
export function initTour({ onEnd }) {
  ended = onEnd;
  $('#tourButton').addEventListener('click', startTour);
  $('#tourSkip').addEventListener('click', endAndReturn);
  $('#tourBack').addEventListener('click', () => show(stop - 1));
  $('#tourNext').addEventListener('click', () => (stop === STOPS.length - 1 ? endAndReturn() : show(stop + 1)));
}
