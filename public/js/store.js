/**
 * Application state. The demo year and the user's own data are separate sessions, so moving
 * between them never loses work. Every change goes through a function here.
 */
import { resolveEvidence } from '../shared/evidence.js';
import { LIMITS } from '../shared/limits.js';

/** Everything Gemini worked out from the entries. */
const noResults = () => ({
  insights: [],        // checked conclusions, each with evidenceIds and revisions
  energy: [],          // {month, score, note}
  rejected: null,      // conclusions that failed the evidence check; null before the first run
  plan: null,
  story: '',
});

const blank = () => ({
  entries: [],         // {id, date, source, text, private}
  skipped: [],         // files from the last upload that could not be read: {name, reason}
  chat: [],            // {role, text, evidenceIds}
  ...noResults(),
});

let active = 'demo';
let sessions = { demo: blank(), own: blank() };
let notify = () => {};

export const activeSession = () => active;
export const getState = (session = active) => sessions[session];
export const watch = (listener) => { notify = listener; };
const changed = () => notify({ active, sessions });

export function set(patch, session = active) {
  sessions = { ...sessions, [session]: { ...sessions[session], ...patch } };
  changed();
}

export function openSession(session) {
  active = session;
  changed();
}

export const clearSession = (session = active) => set(blank(), session);

export function restore(saved) {
  sessions = { demo: { ...blank(), ...saved.sessions.demo }, own: { ...blank(), ...saved.sessions.own } };
  active = saved.active === 'own' && sessions.own.entries.length ? 'own' : 'demo';
  changed();
}

const contentOf = ({ date, source, text }) => JSON.stringify([date, source, text]);

/**
 * Add entries and number them, continuing from the highest id in use so that answers already
 * on screen stay correct. Entries that are already there are left out, so adding a file twice
 * is harmless. New entries make earlier results out of date, so those are cleared.
 * Returns how many were added.
 */
export function addEntries(list, session = active) {
  const { entries } = sessions[session];
  const known = new Set(entries.map(contentOf));
  let last = Math.max(0, ...entries.map((e) => Number(e.id.slice(1))));
  const added = list
    .filter((entry) => !known.has(contentOf(entry)))
    .slice(0, LIMITS.maxEntries - entries.length)
    .map((entry) => ({ ...entry, id: `e${String(++last).padStart(3, '0')}` }));
  if (!added.length) return 0;
  set({ entries: [...entries, ...added].sort((a, b) => a.date.localeCompare(b.date)), ...noResults() }, session);
  return added.length;
}

/** The story is dropped too: it may quote an entry that has just become private. */
export function togglePrivate(id) {
  const { entries } = getState();
  set({ entries: entries.map((e) => (e.id === id ? { ...e, private: !e.private } : e)), story: '' });
}

export const citedEntries = (ids) => resolveEvidence(ids, getState().entries);
