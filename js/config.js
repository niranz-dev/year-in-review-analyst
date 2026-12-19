/** Central configuration. No secrets live here - the API key is supplied at runtime. */
export const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Tried in order; the first model the account can reach wins. */
export const MODEL_CANDIDATES = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

/** Hard caps. They bound memory, request size and cost, and block oversized uploads. */
export const LIMITS = Object.freeze({
  maxFileBytes: 2 * 1024 * 1024,
  maxFiles: 12,
  maxEntries: 1500,
  maxEntryChars: 2000,
  maxPasteChars: 200_000,
  evidencePerInsight: 4,
  requestTimeoutMs: 90_000,
});

export const ALLOWED_EXT = ['txt', 'md', 'csv', 'json', 'log', 'ics'];

export const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
