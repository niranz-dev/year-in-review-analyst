/** What this browser remembers between visits. The server stores none of it. */
const SESSIONS = 'yearlens:v1';
const MODEL = 'yearlens:model';
const TOUR = 'yearlens:tour-seen';
const SIGNED_IN = 'yearlens:signed-in';   // also read by gate.js

// Storage can be full or blocked. The app still works for this visit, so that is not an error.
function put(key, value) {
  try { localStorage.setItem(key, value); } catch { /* keep going */ }
}

function get(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

const SAVE_DELAY_MS = 250;
let unsaved = null;
let timer;

/** Write whatever is waiting. Also called when the page is hidden, so nothing is lost. */
export function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (unsaved) put(SESSIONS, JSON.stringify(unsaved));
  unsaved = null;
}

/** One action often changes the state several times, so those changes are written together. */
export function save(state) {
  unsaved = state;
  timer ??= setTimeout(flush, SAVE_DELAY_MS);
}

export function load() {
  try {
    const saved = JSON.parse(get(SESSIONS));
    return saved?.sessions?.demo && saved.sessions.own ? saved : null;
  } catch {
    return null;
  }
}

export const saveModel = (id) => put(MODEL, id);
export const loadModel = () => get(MODEL);

export const saveTourSeen = () => put(TOUR, 'yes');
export const tourSeen = () => get(TOUR) === 'yes';

export const saveSignedIn = (signedIn) => put(SIGNED_IN, signedIn ? 'yes' : '');
export const isSignedIn = () => get(SIGNED_IN) === 'yes';
