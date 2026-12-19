/** The AI status in the header: whether Gemini is connected, and which model writes the results. */
import { $, el, setText } from './dom.js';

const menu = () => $('#ai');

function setOpen(open) {
  menu().classList.toggle('open', open);
  $('#aiStatus').setAttribute('aria-expanded', String(open));
}

/** Hovering shows the panel through CSS. Clicking, tapping and the keyboard are handled here. */
export function initAi() {
  $('#aiStatus').addEventListener('click', () => setOpen(!menu().classList.contains('open')));
  menu().addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    setOpen(false);
    $('#aiStatus').focus();
  });
  document.addEventListener('click', (ev) => { if (!menu().contains(ev.target)) setOpen(false); });
}

function option(model, chosen, onChoose) {
  const radio = el('input');
  radio.type = 'radio';
  radio.name = 'model';
  radio.value = model.id;
  radio.checked = model.id === chosen;
  radio.addEventListener('change', () => onChoose(model.id));
  return el('label', 'model', radio, el('span', null, el('b', null, model.name), el('small', null, model.note)));
}

export function renderAi({ connected, models = [] }, { chosen, onChoose }) {
  $('#aiStatus').classList.toggle('off', !connected);
  setText('#aiLabel', connected ? 'GenAI powered' : 'GenAI offline');
  setText('#aiTitle', connected ? 'Gemini is connected' : 'Gemini cannot be reached');
  setText('#aiText', connected
    ? 'Every result is written live by the model chosen here. Change it at any time.'
    : 'You can still upload files and see your charts. Please try the AI features again in a minute.');
  $('#modelList').replaceChildren(...models.map((model) => option(model, chosen, onChoose)));
}
