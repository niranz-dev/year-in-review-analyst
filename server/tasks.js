/**
 * The five things Gemini does here. Each task validates its input, makes one live model call
 * and checks the output against the supplied entries before returning it.
 */
import * as prompts from './prompts.js';
import { RequestError, readEntries, readHistory, readInsight, readInsights, readQuestion } from './validate.js';
import { resolveEvidence, splitEvidence, verifyInsight } from '../public/shared/evidence.js';
import { publicEntries, scrub, splitByPrivacy } from '../public/shared/privacy.js';
import { MONTHS } from '../public/shared/limits.js';

export const TASK_NAMES = ['analyse', 'ask', 'challenge', 'plan', 'story'];

const KINDS = ['pattern', 'turning-point', 'blind-spot'];

/** Models write months as "Jan", "January 2026" or "2026-01"; the chart needs one form. */
export function monthLabel(raw) {
  const value = String(raw);
  const numeric = /^\d{4}-(\d{1,2})/.exec(value);
  return (numeric && MONTHS[Number(numeric[1]) - 1]) || value.slice(0, 3);
}

/** `generate(prompt, schema)` is passed in, so tests can run every task without a network. */
export function createTasks(generate) {
  return {
    async analyse(body) {
      const entries = readEntries(body.entries);
      const out = await generate(prompts.analysis(entries), prompts.analysisSchema);
      const insights = out.insights.map((insight) => verifyInsight(insight, entries)).filter(Boolean);
      return {
        insights: insights.map((insight, i) => ({
          ...insight,
          id: `i${i + 1}`,
          kind: KINDS.includes(insight.kind) ? insight.kind : 'pattern',
        })),
        rejected: out.insights.length - insights.length,
        energy: out.energy.map((m) => ({ ...m, month: monthLabel(m.month) })),
      };
    },

    async ask(body) {
      const entries = readEntries(body.entries);
      const question = readQuestion(body.question);
      return splitEvidence(await generate(prompts.ask(entries, readHistory(body.history), question)), entries);
    },

    async challenge(body) {
      const entries = readEntries(body.entries);
      const prompt = prompts.challenge(entries, readInsight(body.insight), readQuestion(body.objection, 'Objection'));
      const revised = verifyInsight(await generate(prompt, prompts.challengeSchema), entries);
      if (!revised) throw new RequestError(422, 'The revision cited no real entries, so the original stands.');
      return revised;
    },

    async plan(body) {
      const entries = readEntries(body.entries);
      const plan = await generate(prompts.plan(entries, readInsights(body.insights)), prompts.planSchema);
      return {
        ...plan,
        goals: plan.goals.map((goal) => ({ ...goal, basedOn: resolveEvidence(goal.basedOn, entries).map((e) => e.id) })),
      };
    },

    /** Private material is removed here as well as in the browser, so it never reaches this prompt. */
    async story(body) {
      const entries = publicEntries(readEntries(body.entries));
      if (!entries.length) throw new RequestError(400, 'Every entry is private, so there is nothing to share.');
      const insights = body.insights?.length ? readInsights(body.insights) : [];
      const { shareable } = splitByPrivacy(insights, entries);
      return { story: scrub(await generate(prompts.story(entries, shareable))) };
    },
  };
}
