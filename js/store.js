/** Single source of truth plus a minimal observer, so the UI never re-reads the DOM for state. */
import { LIMITS } from './config.js';

const listeners = new Set();

const state = {
  apiKey: '',          // session-only, never persisted to disk
  model: null,
  entries: [],         // Entry[] = {id,date,source,kind,text,private}
  insights: [],        // Insight[] from the analysis pass
  energy: [],          // [{month, score, note}]
  chat: [],            // [{role,text}]
  plan: null,
  story: null,
  demo: true,          // true until a usable key is supplied
};

export const getState = () => state;

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function set(patch) {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn(state));
}

export function addEntries(list) {
  const room = LIMITS.maxEntries - state.entries.length;
  const merged = state.entries.concat(list.slice(0, Math.max(0, room)));
  merged.sort((a, b) => a.date.localeCompare(b.date));
  set({ entries: merged });
  return merged.length;
}

export function togglePrivate(id) {
  set({
    entries: state.entries.map((e) => (e.id === id ? { ...e, private: !e.private } : e)),
  });
}

export function reset() {
  set({ entries: [], insights: [], energy: [], chat: [], plan: null, story: null });
}

/** Look up the real entries behind an insight, silently dropping ids the model invented. */
export function resolveEvidence(ids = []) {
  const byId = new Map(state.entries.map((e) => [e.id, e]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
