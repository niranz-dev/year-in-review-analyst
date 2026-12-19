/** The Share tab: what is held back, and the story itself. */
import { $, el, setText } from './dom.js';
import { plural } from './evidence.js';
import { getState } from '../store.js';
import { publicEntries, splitByPrivacy } from '../../shared/privacy.js';

function renderPrivacyCheck({ entries, insights }) {
  const open = publicEntries(entries).length;
  const { withheld } = splitByPrivacy(insights, entries);
  setText('#statPublic', open);
  setText('#statHeld', entries.length - open);
  setText('#statWithheld', withheld.length);

  $('#privacyCheck').replaceChildren(
    el('p', null, `${plural(entries.length - open, 'private entry is', 'private entries are')} left out before the story is written.`),
    el('p', null, withheld.length
      ? `${plural(withheld.length, 'conclusion cites', 'conclusions cite')} a private entry, so the story leaves out:`
      : 'No conclusion cites a private entry.'),
    el('ul', 'withheld', ...withheld.map((insight) => el('li', null, insight.title))));
}

/** The model returns a title line, then paragraphs. */
function renderStory(story) {
  const [title, ...paragraphs] = story.trim().split(/\n+/);
  $('#storyOut').replaceChildren(...(story
    ? [el('h3', null, title.replace(/^[#*\s]+|[*\s]+$/g, '')), ...paragraphs.map((text) => el('p', null, text))]
    : [el('p', 'empty', 'Your story appears here once you generate it.')]));
}

export function renderShare() {
  const state = getState();
  renderPrivacyCheck(state);
  renderStory(state.story);
}
