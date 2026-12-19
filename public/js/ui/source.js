/** The bar that says which data is on screen: the demo year or the user's own. */
import { $, setText } from './dom.js';
import { plural } from './evidence.js';
import { activeSession, getState } from '../store.js';
import { sourcesOf } from '../summary.js';

export function renderSource() {
  const session = activeSession();
  const { entries } = getState();
  $('#useDemo').setAttribute('aria-pressed', String(session === 'demo'));
  $('#useOwn').setAttribute('aria-pressed', String(session === 'own'));
  $('#clearOwn').hidden = session === 'demo';
  const size = `${plural(entries.length, 'entry', 'entries')} from ${plural(sourcesOf(entries).size, 'source', 'sources')}`;
  setText('#sourceNote', session === 'demo'
    ? `You are exploring a made-up team lead's year: ${size}.`
    : `You are exploring your own data: ${size}, saved in this browser only.`);
}
