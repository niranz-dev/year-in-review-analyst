/** Keeps both sessions in this browser, so a refresh does not lose them. The server stores nothing. */
const KEY = 'hindsight:v1';

export function save(state) {
  // Storage can be full or blocked. The app still works for this visit, so that is not an error.
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* keep going */ }
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.sessions?.demo && saved.sessions.own ? saved : null;
  } catch {
    return null;
  }
}
