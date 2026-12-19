/** Central configuration. No secrets live here - the API key is supplied at runtime. */
export const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Tried in order; the first model the account can reach wins. */
export const MODEL_CANDIDATES = ['gemini-2.5-flash', 'gemini-2.0-flash'];

/** Hard caps. They bound memory, request size and cost, and block oversized uploads. */
export const LIMITS = Object.freeze({
  maxFileBytes: 2 * 1024 * 1024,
  maxFiles: 12,
  maxEntries: 1500,
  maxEntryChars: 2000,
  maxPasteChars: 200_000,
  evidencePerInsight: 4,
  requestTimeoutMs: 45_000,
});

export const ALLOWED_EXT = ['txt', 'md', 'csv', 'json', 'log'];

export const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
