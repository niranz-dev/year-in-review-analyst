/** Application state. Every change goes through a function here, and one watcher hears about it. */
import { resolveEvidence } from '../shared/evidence.js';
import { LIMITS } from '../shared/limits.js';

const blank = () => ({
  sample: false,       // true while the built-in sample year is loaded
  entries: [],         // {id, date, source, text, private}
  insights: [],        // checked conclusions, each with evidenceIds and revisions
  energy: [],          // {month, score, note}
  rejected: null,      // conclusions that failed the evidence check; null before the first run
  chat: [],            // {role, text, evidenceIds}
  plan: null,
  story: '',
});

let state = blank();
let notify = () => {};

export const getState = () => state;
export const watch = (listener) => { notify = listener; };

export function set(patch) {
  state = { ...state, ...patch };
  notify(state);
}

export const reset = () => set(blank());
export const restore = (saved) => set({ ...blank(), ...saved });

/**
 * Add entries and number them. Numbering continues from the highest id in use, so citations
 * already on screen stay correct. Real entries replace the sample instead of mixing with it.
 */
export function addEntries(list, { sample = false } = {}) {
  if (sample || state.sample) reset();
  const { entries } = state;
  let last = Math.max(0, ...entries.map((e) => Number(e.id.slice(1))));
  const added = list
    .slice(0, LIMITS.maxEntries - entries.length)
    .map((entry) => ({ ...entry, id: `e${String(++last).padStart(3, '0')}` }));
  set({ sample, entries: [...entries, ...added].sort((a, b) => a.date.localeCompare(b.date)) });
  return added.length;
}

/** The story is dropped too: it may quote an entry that has just become private. */
export function togglePrivate(id) {
  set({
    entries: state.entries.map((e) => (e.id === id ? { ...e, private: !e.private } : e)),
    story: '',
  });
}

export const citedEntries = (ids) => resolveEvidence(ids, state.entries);
