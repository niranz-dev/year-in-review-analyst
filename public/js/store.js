/**
 * Application state. The demo year and the user's own data are separate sessions, so moving
 * between them never loses work. Every change goes through a function here.
 */
import { resolveEvidence } from '../shared/evidence.js';
import { LIMITS } from '../shared/limits.js';

const blank = () => ({
  entries: [],         // {id, date, source, text, private}
  skipped: [],         // files from the last upload that could not be read: {name, reason}
  insights: [],        // checked conclusions, each with evidenceIds and revisions
  energy: [],          // {month, score, note}
  rejected: null,      // conclusions that failed the evidence check; null before the first run
  chat: [],            // {role, text, evidenceIds}
  plan: null,
  story: '',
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

/**
 * Add entries and number them. Numbering continues from the highest id in use, so citations
 * already on screen stay correct. Returns how many fitted.
 */
export function addEntries(list, session = active) {
  const { entries } = sessions[session];
  let last = Math.max(0, ...entries.map((e) => Number(e.id.slice(1))));
  const added = list
    .slice(0, LIMITS.maxEntries - entries.length)
    .map((entry) => ({ ...entry, id: `e${String(++last).padStart(3, '0')}` }));
  set({ entries: [...entries, ...added].sort((a, b) => a.date.localeCompare(b.date)) }, session);
  return added.length;
}

/** The story is dropped too: it may quote an entry that has just become private. */
export function togglePrivate(id) {
  const { entries } = getState();
  set({ entries: entries.map((e) => (e.id === id ? { ...e, private: !e.private } : e)), story: '' });
}

export const citedEntries = (ids) => resolveEvidence(ids, getState().entries);
