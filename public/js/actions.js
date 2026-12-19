/**
 * What the app can do. Each action asks the server for a live result and stores it in the
 * session it started from, even if the user has moved to the other one meanwhile.
 */
import { request } from './api.js';
import { activeSession, getState, set } from './store.js';
import { publicEntries, splitByPrivacy } from '../shared/privacy.js';

/** Only the fields the server needs leave the browser. */
const slim = (entries) => entries.map(({ id, date, source, text, private: isPrivate }) => ({ id, date, source, text, private: isPrivate }));

/**
 * Ask the server, and refuse the result if the entries changed while it was working. Its
 * citations may no longer match, or it may quote an entry that has just become private.
 */
async function requestFor(session, task, body) {
  const { entries } = getState(session);
  const result = await request(task, body);
  if (getState(session).entries !== entries) throw new Error('Your entries changed while Gemini was working. Please run it again.');
  return result;
}

function entriesOf(session) {
  const { entries } = getState(session);
  if (!entries.length) throw new Error('There are no entries yet. Upload a file or use the demo data.');
  return slim(entries);
}

const analysing = new Map();

/** Opening two tabs at once must not run, or pay for, the same analysis twice. */
export function analyse(session = activeSession()) {
  if (!analysing.has(session)) {
    analysing.set(session, runAnalysis(session).finally(() => analysing.delete(session)));
  }
  return analysing.get(session);
}

/** A new analysis replaces the plan and story, which were built on the old one. */
async function runAnalysis(session) {
  const { insights, energy, rejected } = await requestFor(session, 'analyse', { entries: entriesOf(session) });
  set({ insights: insights.map((i) => ({ ...i, revisions: [] })), energy, rejected, plan: null, story: '' }, session);
}

export async function ask(question, session = activeSession()) {
  const { text, evidenceIds } = await requestFor(session, 'ask', { entries: entriesOf(session), question, history: getState(session).chat });
  set({ chat: [...getState(session).chat, { role: 'user', text: question }, { role: 'assistant', text, evidenceIds }] }, session);
}

export async function challenge(insight, objection, session = activeSession()) {
  const { whatChanged, ...revision } = await requestFor(session, 'challenge', { entries: entriesOf(session), insight, objection });
  set({
    insights: getState(session).insights.map((i) => (i.id === insight.id
      ? { ...i, ...revision, revisions: [...i.revisions, { objection, whatChanged }] }
      : i)),
  }, session);
}

/** The plan is built on conclusions, so a year that has not been analysed yet is analysed first. */
export async function draftPlan(session = activeSession()) {
  if (!getState(session).insights.length) await analyse(session);
  const { insights } = getState(session);
  if (!insights.length) throw new Error('Your entries did not support any conclusions, so there is nothing to plan from yet.');
  set({ plan: await requestFor(session, 'plan', { entries: entriesOf(session), insights }) }, session);
}

export async function writeStory(session = activeSession()) {
  const entries = entriesOf(session);
  const { shareable } = splitByPrivacy(getState(session).insights, entries);
  const { story } = await requestFor(session, 'story', { entries: publicEntries(entries), insights: shareable });
  set({ story }, session);
}
