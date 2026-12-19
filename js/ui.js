/**
 * Rendering. Every value that came from a file or from the model is written with
 * textContent, never innerHTML, so untrusted content cannot become markup.
 */
import { MONTHS } from './config.js';
import { getState, togglePrivate } from './store.js';
import { audit } from './privacy.js';

export const $ = (sel) => document.querySelector(sel);

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

/* ---------------- tabs: WAI-ARIA pattern with a roving tabindex ---------------- */

const TABS = ['data', 'insights', 'ask', 'plan', 'story'];

export function showTab(name, { focus = false } = {}) {
  for (const t of document.querySelectorAll('[role="tab"]')) {
    const selected = t.dataset.tab === name;
    t.setAttribute('aria-selected', String(selected));
    // Only the selected tab is in the tab order; arrow keys move between them.
    t.tabIndex = selected ? 0 : -1;
    if (selected && focus) t.focus();
  }
  for (const n of TABS) $(`#panel-${n}`).hidden = n !== name;
}

/** Left/Right cycle, Home/End jump - the behaviour a screen-reader user expects. */
export function onTabKeydown(ev) {
  const keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' };
  const action = keys[ev.key];
  if (action === undefined) return;
  ev.preventDefault();
  const current = TABS.indexOf(ev.currentTarget.dataset.tab);
  const next = action === 'first' ? 0
    : action === 'last' ? TABS.length - 1
    : (current + action + TABS.length) % TABS.length;
  showTab(TABS[next], { focus: true });
}

/* ---------------- timeline ---------------- */

function entryRow(e) {
  const tr = el('tr');
  tr.dataset.id = e.id;
  if (e.private) tr.className = 'is-private';

  const tdP = el('td');
  const cb = el('input');
  cb.type = 'checkbox';
  cb.checked = e.private;
  cb.setAttribute('aria-label', `Mark the entry from ${e.date} private`);
  cb.addEventListener('change', () => {
    togglePrivate(e.id);
    // Update just this row. Rebuilding the whole table on one checkbox would be
    // O(n) work and would also throw away the user's focus position.
    const fresh = getState().entries.find((x) => x.id === e.id);
    tr.classList.toggle('is-private', fresh.private);
    renderPrivacyHint();
    renderAudit();
  });
  tdP.append(cb);

  tr.append(tdP, el('td', null, e.date), el('td', null, e.source), el('td', null, e.text));
  return tr;
}

/** Headline counts and the private tally, both derived from the loaded entries. */
export function renderPrivacyHint() {
  const { entries } = getState();
  const priv = entries.filter((x) => x.private).length;
  const distinct = (pick) => new Set(entries.map(pick)).size;
  $('#statEntries').textContent = entries.length;
  $('#statSources').textContent = distinct((e) => e.source);
  $('#statMonths').textContent = distinct((e) => e.date.slice(0, 7));
  $('#statPrivate').textContent = priv;
  $('#privHint').textContent = entries.length
    ? `— ${priv} of ${entries.length} marked private and held back from the shareable story`
    : '';
}

export function renderEntries() {
  const { entries } = getState();
  const body = $('#entryBody');
  clear(body);
  const frag = document.createDocumentFragment();
  for (const e of entries) frag.append(entryRow(e));
  body.append(frag);
  renderPrivacyHint();
}

/* ---------------- insights ---------------- */

export function renderEnergy() {
  const { energy } = getState();
  const box = $('#energyChart');
  clear(box);
  if (!energy.length) {
    box.append(el('span', 'empty', 'Run the analysis to see your year month by month.'));
    return;
  }
  // Diverging around a zero baseline: draining months read down, energising months up.
  // A single-direction bar chart would hide the sign, which is the whole point here.
  const max = Math.max(...energy.map((m) => Math.abs(m.score)), 1);
  const scores = energy.map((m) => m.score);
  const peaks = [Math.max(...scores), Math.min(...scores)];
  for (const m of energy) {
    const label = MONTHS.includes(m.month) ? m.month : String(m.month).slice(0, 3);
    const pct = `${Math.max(7, (Math.abs(m.score) / max) * 100)}%`;

    const bar = el('div', peaks.includes(m.score) ? 'bar peak' : 'bar');
    bar.title = `${label}: ${m.score > 0 ? '+' : ''}${m.score} — ${m.note}`;

    const top = el('div', 'half top');
    const bot = el('div', 'half bot');
    const fill = el('i');
    fill.style.height = pct;
    if (m.score !== 0) (m.score > 0 ? top : bot).append(fill);

    bar.append(top, bot, el('span', null, label));
    box.append(bar);
  }
}

/**
 * The challenge control. An inline form rather than window.prompt(): prompt() blocks the
 * main thread, cannot be styled or labelled, and is suppressed outright in sandboxed frames.
 */
function challengeForm(insight, onSubmit, trigger) {
  const form = el('form', 'challenge');
  const id = `objection-${insight.id}`;

  const label = el('label', 'block', 'What do you think is wrong about this?');
  label.htmlFor = id;

  const box = el('textarea');
  box.id = id;
  box.rows = 3;
  box.value = 'This reads the cause backwards — ';

  const row = el('div', 'cardrow');
  const send = el('button', 'primary', 'Rethink it');
  send.type = 'submit';
  const cancel = el('button', 'ghost', 'Cancel');
  cancel.type = 'button';
  row.append(send, cancel);

  const close = () => {
    form.remove();
    trigger.hidden = false;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  };
  cancel.addEventListener('click', close);
  form.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const text = box.value.trim();
    if (!text) { box.focus(); return; }
    send.disabled = true;
    send.textContent = 'Rethinking…';
    onSubmit(text);
  });

  form.append(label, box, row);
  return { form, focus: () => { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } };
}

export function renderInsights({ onChallenge }) {
  const { insights, entries } = getState();
  const list = $('#insightList');
  clear(list);
  if (!insights.length) return;

  const byId = new Map(entries.map((e) => [e.id, e]));

  for (const ins of insights) {
    const card = el('article', 'card');
    card.append(el('div', `kind${ins.kind === 'blind-spot' ? ' blind' : ''}`, ins.kind.replace('-', ' ')));

    const h = el('h4', null, ins.title);
    h.append(el('span', `conf ${ins.confidence}`, `${ins.confidence} confidence`));
    card.append(h, el('p', null, ins.detail));

    if (ins.thinEvidence) card.append(el('p', 'thin', `Thin evidence — ${ins.thinEvidence}`));

    const ev = el('div', 'evidence');
    ev.append(el('strong', null,
      `Gemini cited ${ins.evidenceIds.length} entr${ins.evidenceIds.length > 1 ? 'ies' : 'y'} · each one verified:`));
    const ul = el('ul');
    for (const id of ins.evidenceIds) {
      const e = byId.get(id);
      if (!e) continue;
      const li = el('li', null, `${e.date} · ${e.text}`);
      if (e.private) li.append(el('span', 'conf low', ' private'));
      ul.append(li);
    }
    ev.append(ul);
    card.append(ev);

    for (const r of ins.revisions || []) {
      card.append(el('div', 'revised', `Revised after you pushed back ("${r.objection}") — ${r.whatChanged}`));
    }

    const row = el('div', 'cardrow');
    const btn = el('button', null, 'I disagree with this');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    row.append(btn);
    card.append(row);

    btn.addEventListener('click', () => {
      const { form, focus } = challengeForm(ins, (text) => onChallenge(ins, text), btn);
      btn.hidden = true;
      btn.setAttribute('aria-expanded', 'true');
      card.append(form);
      focus();
    });

    list.append(card);
  }
}

/* ---------------- chat, plan, story ---------------- */

export function pushMessage(role, text) {
  const log = $('#chatLog');
  const msg = el('div', `msg ${role}`, text);
  log.append(msg);
  log.scrollTop = log.scrollHeight;
  return msg;
}

export function renderPlan(plan) {
  const out = $('#planOut');
  clear(out);
  if (!plan) return;

  out.append(el('div', 'summary', `Capacity check — ${plan.capacityNote}`));

  for (const g of plan.goals) {
    const box = el('section', 'goal');
    box.append(el('h4', null, g.goal), el('p', null, g.why));
    box.append(el('p', 'muted', `First step this week: ${g.firstStep}`));
    const ol = el('ol');
    g.milestones.forEach((m) => ol.append(el('li', null, m)));
    box.append(ol);
    box.append(el('p', 'thin', `Most likely way this fails — ${g.risk}`));
    out.append(box);
  }

  const drop = el('section', 'goal');
  drop.append(el('h4', null, 'Deliberately not doing'));
  const ul = el('ul');
  plan.notDoing.forEach((n) => ul.append(el('li', null, n)));
  drop.append(ul);
  out.append(drop);
}

export function renderAudit() {
  const a = audit();
  const box = $('#privacyAudit');
  clear(box);
  box.className = `audit${a.privateCount || a.insightsBlocked ? '' : ' ok'}`;
  box.append(el('strong', null, 'Privacy check: '));
  box.append(document.createTextNode(
    `${a.privateCount} of ${a.totalEntries} entries marked private and excluded. `
    + `${a.insightsBlocked} conclusion${a.insightsBlocked === 1 ? '' : 's'} withheld because `
    + `${a.insightsBlocked === 1 ? 'it rests' : 'they rest'} on private material. `
    + `${a.insightsKept} shareable.`));
  if (a.blockedTitles.length) {
    const ul = el('ul');
    a.blockedTitles.forEach((t) => ul.append(el('li', null, `Withheld: ${t}`)));
    box.append(ul);
  }
}

export function renderStory(text) {
  const out = $('#storyOut');
  clear(out);
  if (text) out.append(el('div', 'storycard', text));
}

export function setBusy(button, busy, idleLabel) {
  button.disabled = busy;
  button.setAttribute('aria-busy', String(busy));
  button.textContent = busy ? 'Working…' : idleLabel;
}
