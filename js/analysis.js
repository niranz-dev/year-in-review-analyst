/**
 * Orchestration layer.
 *
 * Every function here reaches a live Gemini call. There is deliberately no offline
 * or pre-computed path: a canned answer dressed up as model output would be a lie
 * about what the product does, so when there is no key the UI says so and stops.
 */
import { generate } from './gemini.js';
import * as P from './prompts.js';
import { getState, set, resolveEvidence } from './store.js';
import { publicEntries, shareableInsights, scrub } from './privacy.js';

export class NeedsKeyError extends Error {
  constructor() {
    super('Connect a Gemini API key to run this. Nothing here is pre-computed — '
        + 'every insight comes from a live model call on your own entries.');
    this.name = 'NeedsKeyError';
  }
}

function requireKey() {
  if (!getState().apiKey) throw new NeedsKeyError();
}

/**
 * Drop cited ids that do not exist, then re-grade confidence from what survived.
 * This is what makes "tied to specific evidence" true rather than merely claimed.
 */
export function verifyInsights(insights) {
  return insights
    .map((ins, i) => {
      const real = resolveEvidence(ins.evidenceIds || []).map((e) => e.id);
      const dropped = (ins.evidenceIds || []).length - real.length;
      let confidence = ins.confidence;
      let thinEvidence = ins.thinEvidence || '';
      if (real.length === 0) return null;
      if (real.length === 1 && confidence === 'high') confidence = 'medium';
      if (dropped > 0) {
        confidence = confidence === 'high' ? 'medium' : 'low';
        thinEvidence = thinEvidence
          || `${dropped} cited source${dropped > 1 ? 's' : ''} could not be matched to a real entry, so this is held loosely.`;
      }
      if (confidence === 'low' && !thinEvidence) {
        thinEvidence = `Resting on ${real.length} entr${real.length > 1 ? 'ies' : 'y'} — too little to call this a pattern.`;
      }
      return {
        ...ins,
        id: ins.id || `i${i}`,
        evidenceIds: real,   // keep every id: the privacy check must see all of them
        confidence,
        thinEvidence: confidence === 'high' ? '' : thinEvidence,
        revisions: ins.revisions || [],
      };
    })
    .filter(Boolean);
}

export async function analyseYear() {
  requireKey();
  const { entries } = getState();
  if (!entries.length) throw new Error('Load some entries first.');

  const out = await generate(P.analysisPrompt(entries), P.analysisSchema);
  set({ energy: out.energy || [], insights: verifyInsights(out.insights || []) });
  return { model: getState().model, raw: (out.insights || []).length };
}

export async function ask(question) {
  requireKey();
  const { entries, chat } = getState();
  return generate(P.askPrompt(entries, chat, question));
}

export async function challenge(insightId, objection) {
  requireKey();
  const { entries, insights } = getState();
  const target = insights.find((i) => i.id === insightId);
  if (!target) throw new Error('Insight not found.');

  const revised = await generate(P.challengePrompt(entries, target, objection), P.challengeSchema);

  // A revision has to clear the same evidence check as a first-pass insight.
  const [merged] = verifyInsights([{
    ...target,
    ...revised,
    revisions: [
      ...target.revisions,
      { was: target.title, objection, whatChanged: revised.whatChanged },
    ],
  }]);
  if (!merged) throw new Error('The revision cited no real entries, so the original stands.');
  set({ insights: insights.map((i) => (i.id === insightId ? merged : i)) });
  return merged;
}

export async function makePlan() {
  requireKey();
  const { entries, insights } = getState();
  if (!insights.length) throw new Error('Run the analysis first.');
  const plan = await generate(P.planPrompt(entries, insights), P.planSchema);
  set({ plan });
  return plan;
}

/** The story is generated from public material only — privacy is enforced before the call. */
export async function makeStory() {
  requireKey();
  const { entries, insights } = getState();
  const safeEntries = publicEntries(entries);
  const { kept } = shareableInsights(insights, entries);
  if (!safeEntries.length) throw new Error('Every entry is marked private — nothing to share.');

  const story = scrub(await generate(P.storyPrompt(safeEntries, kept)));
  set({ story });
  return story;
}
