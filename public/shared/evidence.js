/**
 * Evidence rules. A prompt can ask a model to cite its sources but cannot stop it inventing
 * one, so every citation is checked against the entries that were actually supplied.
 */

import { oncePerList } from './once-per-list.js';

const indexById = oncePerList((entries) => new Map(entries.map((e) => [e.id, e])));

/** The real entries behind a list of ids. Ids the model made up are dropped. */
export function resolveEvidence(ids, entries) {
  const byId = indexById(entries);
  return [...new Set(ids ?? [])].map((id) => byId.get(id)).filter(Boolean);
}

/** The prompt asks for at least this many entries before a conclusion counts as well supported. */
const ENTRIES_FOR_HIGH = 4;

/** Lower the model's own confidence to what its surviving evidence can support. */
function grade(claimed, real, invented) {
  if (invented > 0) return claimed === 'high' && real > 1 ? 'medium' : 'low';
  if (real === 1 && claimed === 'high') return 'medium';
  return claimed;
}

/** Anything short of high confidence says why, even when the model gives no reason itself. */
function caveat(insight, confidence, real, invented) {
  if (confidence === 'high') return '';
  if (insight.thinEvidence) return insight.thinEvidence;
  if (invented > 0) return 'Part of what was cited for this could not be found in your entries.';
  if (real < ENTRIES_FOR_HIGH) return `This rests on only ${real === 1 ? 'a single entry' : `${real} entries`}.`;
  return 'The entries point this way but do not settle it.';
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
