/**
 * Evidence rules. A prompt can ask a model to cite its sources but cannot stop it inventing
 * one, so every citation is checked against the entries that were actually supplied.
 */

/** The real entries behind a list of ids. Ids the model made up are dropped. */
export function resolveEvidence(ids, entries) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return [...new Set(ids ?? [])].map((id) => byId.get(id)).filter(Boolean);
}

/** Lower the model's own confidence to what its surviving evidence can support. */
function grade(claimed, real, invented) {
  if (invented > 0) return claimed === 'high' && real > 1 ? 'medium' : 'low';
  if (real === 1 && claimed === 'high') return 'medium';
  return claimed;
}

function caveat(insight, confidence, real, invented) {
  if (confidence === 'high') return '';
  if (insight.thinEvidence) return insight.thinEvidence;
  if (invented > 0) return 'Part of what was cited for this could not be found in your entries.';
  return real === 1 ? 'This rests on a single entry.' : '';
}

/** Returns the insight with checked evidence, or null when nothing real supports it. */
export function verifyInsight(insight, entries) {
  const cited = [...new Set(insight.evidenceIds ?? [])];
  const evidenceIds = resolveEvidence(cited, entries).map((e) => e.id);
  if (!evidenceIds.length) return null;
  const invented = cited.length - evidenceIds.length;
  const confidence = grade(insight.confidence, evidenceIds.length, invented);
  return {
    ...insight,
    evidenceIds,
    confidence,
    thinEvidence: caveat(insight, confidence, evidenceIds.length, invented),
  };
}

/** Separate an answer from its closing "Evidence:" line, keeping only real ids. */
export function splitEvidence(answer, entries) {
  const clean = answer.replace(/\*\*/g, '').trim();
  const at = clean.search(/(^|\n)\s*Evidence:/i);
  if (at < 0) return { text: clean, evidenceIds: [] };
  const cited = clean.slice(at).match(/\be\d{3,}\b/g);
  return { text: clean.slice(0, at).trim(), evidenceIds: resolveEvidence(cited, entries).map((e) => e.id) };
}
