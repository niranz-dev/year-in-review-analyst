/**
 * Privacy boundary. Anything the user marks private must not reach the shareable story,
 * neither as a quote nor as the basis for a claim.
 */
import { getState } from './store.js';

const PII = [
  [/\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g, '[email removed]'],
  [/\b(?:\+?\d{1,3}[ -]?)?\d{10}\b/g, '[number removed]'],
  [/\b(?:₹|INR|Rs\.?)\s?[\d,]+(?:\.\d+)?\b/gi, '[amount removed]'],
];

export const publicEntries = (entries) => entries.filter((e) => !e.private);
export const privateEntries = (entries) => entries.filter((e) => e.private);

/** Strip residual identifiers from any text that is about to be shared. */
export function scrub(text = '') {
  return PII.reduce((acc, [re, repl]) => acc.replace(re, repl), text);
}

/**
 * An insight is safe to share only when every entry it leans on is public.
 * Insights with no surviving evidence are dropped rather than quietly published.
 */
export function shareableInsights(insights, entries) {
  const privateIds = new Set(privateEntries(entries).map((e) => e.id));
  const kept = [];
  const blocked = [];
  for (const ins of insights) {
    const touchesPrivate = (ins.evidenceIds || []).some((id) => privateIds.has(id));
    (touchesPrivate ? blocked : kept).push(ins);
  }
  return { kept, blocked };
}

export function audit() {
  const { entries, insights } = getState();
  const priv = privateEntries(entries);
  const { kept, blocked } = shareableInsights(insights, entries);
  return {
    totalEntries: entries.length,
    privateCount: priv.length,
    insightsKept: kept.length,
    insightsBlocked: blocked.length,
    blockedTitles: blocked.map((b) => b.title),
  };
}
