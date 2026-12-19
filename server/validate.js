/** Request validation. Everything from the browser is untrusted until it has passed through here. */
import { LIMITS } from '../public/shared/limits.js';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const ENTRY_ID = /^e\d{3,6}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(value, name, max) {
  if (typeof value !== 'string' || !value.trim()) throw new RequestError(400, `${name} is missing.`);
  if (value.length > max) throw new RequestError(400, `${name} is too long. The limit is ${max} characters.`);
  return value.trim();
}

function list(value, name, max) {
  if (!Array.isArray(value) || !value.length) throw new RequestError(400, `${name} are missing.`);
  if (value.length > max) throw new RequestError(400, `Too many ${name.toLowerCase()}. The limit is ${max}.`);
  return value;
}

export function readEntries(raw) {
  return list(raw, 'Entries', LIMITS.maxEntries).map((e) => {
    if (!ENTRY_ID.test(e?.id) || !ISO_DATE.test(e?.date)) throw new RequestError(400, 'An entry has no valid id or date.');
    return {
      id: e.id,
      date: e.date,
      source: text(e.source, 'Source', 200),
      text: text(e.text, 'Entry text', LIMITS.maxEntryChars),
      private: e.private === true,
    };
  });
}

export function readInsight(raw) {
  return {
    title: text(raw?.title, 'Conclusion title', 400),
    detail: text(raw?.detail, 'Conclusion detail', 4000),
    confidence: ['high', 'medium', 'low'].includes(raw.confidence) ? raw.confidence : 'low',
    evidenceIds: (Array.isArray(raw.evidenceIds) ? raw.evidenceIds : []).filter((id) => ENTRY_ID.test(id)),
  };
}

export const readInsights = (raw) => list(raw, 'Conclusions', 20).map(readInsight);

export const readQuestion = (raw, name = 'Question') => text(raw, name, LIMITS.maxQuestionChars);

/** Earlier turns give context only, so anything malformed is skipped rather than refused. */
export function readHistory(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter((m) => ['user', 'assistant'].includes(m?.role) && typeof m.text === 'string')
    .slice(-6)
    .map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }));
}
