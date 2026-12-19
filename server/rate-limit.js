const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** How many requests one visitor may make, so that nobody can use up the Gemini credit alone. */
const WINDOWS = {
  task: [{ length: MINUTE, most: 30 }, { length: HOUR, most: 300 }],
  // Guessing a password takes a great many tries. Signing in takes one.
  login: [{ length: MINUTE, most: 15 }, { length: HOUR, most: 120 }],
};

export const LONGEST_WINDOW = HOUR;

/** Decide on a request at `now`, given the times of earlier ones. Refused requests do not count. */
export function admit(earlier, now, kind = 'task') {
  const recent = earlier.filter((time) => now - time < LONGEST_WINDOW);
  const allowed = WINDOWS[kind].every(({ length, most }) => recent.filter((time) => now - time < length).length < most);
  return { allowed, times: allowed ? [...recent, now] : recent };
}

/** One IPv6 household or phone holds a whole range of addresses, so the range counts as one visitor. */
export const visitorFrom = (address) => (address.includes(':') ? address.split(':').slice(0, 4).join(':') : address);
