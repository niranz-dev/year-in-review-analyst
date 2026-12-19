/** What the app can do. Each action asks the server for a live result and stores it. */
import { request } from './api.js';
import { getState, set } from './store.js';
import { publicEntries, splitByPrivacy } from '../shared/privacy.js';

/** Only the fields the server needs leave the browser. */
const slim = (entries) => entries.map(({ id, date, source, text, private: isPrivate }) => ({ id, date, source, text, private: isPrivate }));

/**
 * Ask the server, and refuse the result if the timeline changed while it was working. Its
 * citations may no longer match, or it may quote an entry that has just become private.
 */
async function requestFor(task, body) {
  const { entries } = getState();
  const result = await request(task, body);
  if (getState().entries !== entries) throw new Error('Your entries changed while Gemini was working. Please run it again.');
  return result;
}

function loadedEntries() {
  const { entries } = getState();
  if (!entries.length) throw new Error('Add some entries in the Your year tab first.');
  return slim(entries);
}

/** A new analysis replaces the plan and story, which were built on the old one. */
export async function analyse() {
  const { insights, energy, rejected } = await requestFor('analyse', { entries: loadedEntries() });
  set({ insights: insights.map((i) => ({ ...i, revisions: [] })), energy, rejected, plan: null, story: '' });
}

export async function ask(question) {
  const { chat } = getState();
  const { text, evidenceIds } = await requestFor('ask', { entries: loadedEntries(), question, history: chat });
  set({ chat: [...getState().chat, { role: 'user', text: question }, { role: 'assistant', text, evidenceIds }] });
}

export async function challenge(insight, objection) {
  const { whatChanged, ...revision } = await requestFor('challenge', { entries: loadedEntries(), insight, objection });
  set({
    insights: getState().insights.map((i) => (i.id === insight.id
      ? { ...i, ...revision, revisions: [...i.revisions, { objection, whatChanged }] }
      : i)),
  });
}

export async function draftPlan() {
  const entries = loadedEntries();
  const { insights } = getState();
  if (!insights.length) throw new Error('Analyse your year first. The plan is built from those conclusions.');
  set({ plan: await requestFor('plan', { entries, insights }) });
}

export async function writeStory() {
  const entries = loadedEntries();
  const { shareable } = splitByPrivacy(getState().insights, entries);
  const { story } = await requestFor('story', { entries: publicEntries(entries), insights: shareable });
  set({ story });
}
