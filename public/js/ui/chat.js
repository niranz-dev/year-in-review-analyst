/** The Ask anything tab. */
import { $, el, icon } from './dom.js';
import { evidenceChips } from './evidence.js';
import { citedEntries, getState } from '../store.js';

function answer({ text, evidenceIds }) {
  const entries = citedEntries(evidenceIds);
  return el('div', 'msg bot', text,
    el('p', 'label', entries.length ? 'Entries used' : 'No entries were cited, so treat this answer with care.'),
    evidenceChips(entries));
}

export function renderChat() {
  const { chat } = getState();
  if (!chat.length) {
    $('#chatLog').replaceChildren(el('div', 'chat-empty', icon('chat'), el('p', null, 'Pick a question above or type your own. Follow-up questions work too.')));
    return;
  }
  $('#chatLog').replaceChildren(...chat.map((m) => (m.role === 'user' ? el('div', 'msg user', m.text) : answer(m))));
  $('#chatLog').lastElementChild?.scrollIntoView({ block: 'nearest' });
}

/** Show the question at once, with a placeholder where the answer will go. */
export function showPending(question) {
  const pending = el('div', 'msg bot thinking', 'Gemini is reading your entries…');
  if (!getState().chat.length) $('#chatLog').replaceChildren();
  $('#chatLog').append(el('div', 'msg user', question), pending);
  pending.scrollIntoView({ block: 'nearest' });
  return pending;
}

export function failPending(pending, message) {
  pending.className = 'msg bot err';
  pending.textContent = message;
}
