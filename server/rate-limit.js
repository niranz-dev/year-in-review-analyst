/** How many requests one visitor may make. Keeps a single person from using up the Gemini credit. */
const WINDOWS = [
  { length: 60_000, most: 30 },
  { length: 3_600_000, most: 300 },
];

export const LONGEST_WINDOW = Math.max(...WINDOWS.map((w) => w.length));

/** Decide on a request at `now`, given the times of earlier ones. Refused requests do not count. */
export function admit(earlier, now) {
  const recent = earlier.filter((time) => now - time < LONGEST_WINDOW);
  const allowed = WINDOWS.every(({ length, most }) => recent.filter((time) => now - time < length).length < most);
  return { allowed, times: allowed ? [...recent, now] : recent };
}

/** One IPv6 household or phone holds a whole range of addresses, so the range counts as one visitor. */
export const visitorFrom = (address) => (address.includes(':') ? address.split(':').slice(0, 4).join(':') : address);
