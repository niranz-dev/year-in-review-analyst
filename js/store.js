/**
 * Single source of truth. Every mutation goes through a named action here, so the
 * data flow stays one-directional: ingest -> store -> analysis -> ui.
 */
import { LIMITS } from './config.js';
import { resetIds } from './ingest.js';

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

export function set(patch) {
  Object.assign(state, patch);
}

export function addEntries(list) {
  const room = LIMITS.maxEntries - state.entries.length;
  const merged = state.entries.concat(list.slice(0, Math.max(0, room)));
  merged.sort((a, b) => a.date.localeCompare(b.date));
  set({ entries: merged });
  return merged.length;
}

export function togglePrivate(id) {
  set({ entries: state.entries.map((e) => (e.id === id ? { ...e, private: !e.private } : e)) });
}

export function pushChat(role, text) {
  state.chat.push({ role, text });
}

/**
 * Clear the timeline and everything derived from it, and restart entry numbering.
 * Derived state must go too: insights cite entry ids, so keeping them across a
 * reset would leave conclusions pointing at entries that no longer exist.
 */
export function reset() {
  resetIds();
  set({ entries: [], insights: [], energy: [], chat: [], plan: null, story: null });
}

/** Resolve cited ids to real entries, silently dropping any the model invented. */
export function resolveEvidence(ids = []) {
  const byId = new Map(state.entries.map((e) => [e.id, e]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}
