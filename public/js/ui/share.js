/** The Share tab: what is held back, and the story itself. */
import { $, el, setCount } from './dom.js';
import { plural } from './evidence.js';
import { getState } from '../store.js';
import { publicEntries, splitByPrivacy } from '../../shared/privacy.js';

function renderPrivacyCheck({ entries, insights }) {
  const open = publicEntries(entries).length;
  const { withheld } = splitByPrivacy(insights, entries);
  setCount('#statPublic', open);
  setCount('#statHeld', entries.length - open);
  setCount('#statWithheld', withheld.length);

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
    : [el('h3', null, 'Your story will appear here'),
      el('p', null, 'About 150 words in your own voice: how the year opened, what turned, and where it landed.'),
      el('p', null, 'Private entries, and any conclusion that relies on one, are removed before Gemini writes it.')]));
}

export function renderShare() {
  const state = getState();
  renderPrivacyCheck(state);
  renderStory(state.story);
}
