/** Privacy rules. They run in the browser to show what is held back, and on the server to enforce it. */

const IDENTIFIERS = [
  [/\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g, '[email removed]'],
  [/\b(?:\+?\d{1,3}[ -]?)?\d{10}\b/g, '[number removed]'],
  [/(?:₹|\bINR|\bRs\.?)\s?\d[\d,]*(?:\.\d+)?/gi, '[amount removed]'],
];

export const publicEntries = (entries) => entries.filter((e) => !e.private);

/** An insight is shareable only when every entry it cites is present and public. */
export function splitByPrivacy(insights, entries) {
  const open = new Set(publicEntries(entries).map((e) => e.id));
  const isOpen = (insight) => insight.evidenceIds.length > 0 && insight.evidenceIds.every((id) => open.has(id));
  return { shareable: insights.filter(isOpen), withheld: insights.filter((i) => !isOpen(i)) };
}

/** Remove emails, phone numbers and amounts from text that is about to be shared. */
export const scrub = (text) => IDENTIFIERS.reduce((out, [pattern, label]) => out.replace(pattern, label), text);
