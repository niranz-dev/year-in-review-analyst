/** Keeps the session in this browser, so a refresh does not lose it. The server stores nothing. */
const KEY = 'year-in-review:v2';

export function save(state) {
  // Storage can be full or blocked. The app still works for this visit, so that is not an error.
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* keep going */ }
}

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.entries?.length ? saved : null;
  } catch {
    return null;
  }
}
