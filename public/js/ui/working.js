/**
 * The panel in the middle of the screen while Gemini works: what it is doing, on which entries,
 * and for how long. It belongs to the tab that asked, and the page stays usable behind it.
 */
import { $, day, el, setText } from './dom.js';
import { plural } from './evidence.js';
import { prefersStillness } from './motion.js';
import { openTab } from './tabs.js';

const STEP_MS = 450;
const LINES = 3;

const jobs = new Set();   // {tab, title, entries, next, started, dismissed}
let timer;

const line = (entry) => el('li', null, el('b', null, day(entry.date)), el('span', null, entry.text.replaceAll(' | ', ', ')));

/** Move on to the next entry and the next second. */
function step(job) {
  const seconds = Math.round((performance.now() - job.started) / 1000);
  setText('#workingTime', `${plural(seconds, 'second', 'seconds')} so far`);
  if (prefersStillness() || job.entries.length <= LINES) return;
  const list = $('#workingEntries');
  list.append(line(job.entries[job.next % job.entries.length]));
  list.firstElementChild.remove();
  job.next += 1;
}

/** Show the newest job of the open tab, or nothing. */
export function refreshWorking() {
  clearInterval(timer);
  const job = [...jobs].filter((j) => j.tab === openTab() && !j.dismissed).at(-1);
  $('#working').hidden = !job;
  if (!job) return;
  setText('#workingTitle', job.title);
  setText('#workingText', `It has ${plural(job.entries.length, 'entry', 'entries')} to go through. Please wait, this usually takes 5 to 15 seconds.`);
  $('#workingEntries').replaceChildren(...job.entries.slice(0, LINES).map(line));
  step(job);
  timer = setInterval(() => step(job), STEP_MS);
}

/** Returns the function to call when the work is done. */
export function startWorking(tab, title, entries) {
  const job = { tab, title, entries, next: LINES, started: performance.now(), dismissed: false };
  jobs.add(job);
  refreshWorking();
  return () => {
    jobs.delete(job);
    refreshWorking();
  };
}

/** Put the panel away. The work carries on, and its result still appears in its tab. */
export function dismissWorking() {
  for (const job of jobs) job.dismissed = true;
  refreshWorking();
}

export const initWorking = () => $('#keepBrowsing').addEventListener('click', dismissWorking);
