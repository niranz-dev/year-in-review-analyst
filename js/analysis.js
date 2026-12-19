/**
 * Orchestration layer. Each function returns validated data, and every one of them
 * degrades to the pre-computed demo result instead of leaving the screen empty.
 */
import { generate } from './gemini.js';
import * as P from './prompts.js';
import { getState, set, resolveEvidence } from './store.js';
import { publicEntries, shareableInsights, scrub } from './privacy.js';
import { LIMITS } from './config.js';

const loadDemo = (() => {
  let cached = null;
  return async () => {
    if (!cached) cached = await fetch('data/demo-analysis.json').then((r) => r.json());
    return cached;
  };
})();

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
        evidenceIds: real.slice(0, LIMITS.evidencePerInsight),
        confidence,
        thinEvidence: confidence === 'high' ? '' : thinEvidence,
        revisions: ins.revisions || [],
      };
    })
    .filter(Boolean);
}

export async function analyseYear() {
  const { entries, demo } = getState();
  if (!entries.length) throw new Error('Load some entries first.');
  if (demo) {
    const d = await loadDemo();
    set({ energy: d.energy, insights: verifyInsights(d.insights) });
    return { live: false };
  }
  const out = await generate(P.analysisPrompt(entries), P.analysisSchema);
  set({ energy: out.energy || [], insights: verifyInsights(out.insights || []) });
  return { live: true };
}

export async function ask(question) {
  const { entries, chat, demo } = getState();
  if (demo) {
    const d = await loadDemo();
    const hit = d.qa.find((q) => overlap(q.q, question) >= 0.3);
    return hit ? hit.a
      : 'Demo mode answers a fixed set of questions. Add a Gemini key above to ask anything '
        + 'about your year and get an answer grounded in your own entries.';
  }
  return generate(P.askPrompt(entries, chat, question));
}

/** Crude term overlap - enough to route demo questions without pulling in a library. */
function overlap(a, b) {
  const t = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) || []);
  const A = t(a), B = t(b);
  if (!A.size || !B.size) return 0;
  let hits = 0;
  A.forEach((w) => { if (B.has(w)) hits++; });
  return hits / Math.min(A.size, B.size);
}

export async function challenge(insightId, objection) {
  const { entries, insights, demo } = getState();
  const target = insights.find((i) => i.id === insightId);
  if (!target) throw new Error('Insight not found.');

  const revised = demo
    ? demoRevision(target, objection)
    : await generate(P.challengePrompt(entries, target, objection), P.challengeSchema);

  const merged = {
    ...target,
    ...revised,
    evidenceIds: resolveEvidence(revised.evidenceIds || target.evidenceIds).map((e) => e.id),
    revisions: [
      ...target.revisions,
      { was: target.title, objection, whatChanged: revised.whatChanged },
    ],
  };
  set({ insights: insights.map((i) => (i.id === insightId ? merged : i)) });
  return merged;
}

function demoRevision(target, objection) {
  return {
    title: target.title,
    detail: `${target.detail} Revised after your pushback: "${scrub(objection).slice(0, 180)}" — `
      + 'you were there and the entries were not written for analysis, so this is now held as '
      + 'one reading among several rather than a finding.',
    confidence: target.confidence === 'high' ? 'medium' : 'low',
    thinEvidence: 'You dispute this and the entries cannot settle it either way.',
    evidenceIds: target.evidenceIds,
    whatChanged: 'Downgraded: your first-hand account outweighs a pattern inferred from notes.',
  };
}

export async function makePlan() {
  const { entries, insights, demo } = getState();
  if (!insights.length) throw new Error('Run the analysis first.');
  const plan = demo ? (await loadDemo()).plan : await generate(P.planPrompt(entries, insights), P.planSchema);
  set({ plan });
  return plan;
}

/** The story is generated from public material only - privacy is enforced before the call. */
export async function makeStory() {
  const { entries, insights, demo } = getState();
  const safeEntries = publicEntries(entries);
  const { kept } = shareableInsights(insights, entries);
  if (!safeEntries.length) throw new Error('Every entry is marked private — nothing to share.');

  const text = demo
    ? buildDemoStory(kept, (await loadDemo()).story)
    : await generate(P.storyPrompt(safeEntries, kept));

  const story = scrub(text);
  set({ story });
  return story;
}

function buildDemoStory(kept, fallback) {
  if (!kept.length) return 'Everything that shaped this year was marked private, so there is no story to tell publicly.';
  return fallback;
}
