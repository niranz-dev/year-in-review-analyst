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

export function showTab(name) {
  document.querySelectorAll('.tab').forEach((t) =>
    t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  ['data', 'insights', 'ask', 'plan', 'story'].forEach((n) => {
    $(`#panel-${n}`).hidden = n !== name;
  });
}

export function renderEntries() {
  const { entries } = getState();
  const body = $('#entryBody');
  clear(body);
  const frag = document.createDocumentFragment();

  for (const e of entries) {
    const tr = el('tr');
    if (e.private) tr.className = 'is-private';

    const tdP = el('td');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.checked = e.private;
    cb.setAttribute('aria-label', `Mark the entry from ${e.date} private`);
    cb.addEventListener('change', () => { togglePrivate(e.id); renderEntries(); renderAudit(); });
    tdP.append(cb);

    tr.append(tdP, el('td', null, e.date), el('td', null, e.source), el('td', null, e.text));
    frag.append(tr);
  }
  body.append(frag);

  const priv = entries.filter((x) => x.private).length;
  $('#privHint').textContent = entries.length
    ? `— ${priv} of ${entries.length} marked private and held back from the shareable story`
    : '';
}

export function renderEnergy() {
  const { energy } = getState();
  const box = $('#energyChart');
  clear(box);
  if (!energy.length) { box.append(el('span', 'muted', 'Run the analysis to see your year month by month.')); return; }

  const max = Math.max(...energy.map((m) => Math.abs(m.score)), 1);
  for (const m of energy) {
    const bar = el('div', `bar${m.score < 0 ? ' drain' : ''}`);
    const fill = el('i');
    fill.style.height = `${Math.max(6, (Math.abs(m.score) / max) * 100)}%`;
    const label = MONTHS.includes(m.month) ? m.month : String(m.month).slice(0, 3);
    bar.title = `${label}: ${m.score > 0 ? '+' : ''}${m.score} — ${m.note}`;
    bar.append(fill, el('span', null, label));
    box.append(bar);
  }
}

/** One card per insight: claim, confidence, honest caveat, the real entries, and the controls. */
export function renderInsights({ onChallenge }) {
  const { insights, entries } = getState();
  const list = $('#insightList');
  clear(list);
  if (!insights.length) return;

  const byId = new Map(entries.map((e) => [e.id, e]));

  for (const ins of insights) {
    const card = el('div', 'card');
    card.append(el('div', `kind${ins.kind === 'blind-spot' ? ' blind' : ''}`, ins.kind.replace('-', ' ')));

    const h = el('h4', null, ins.title);
    h.append(el('span', `conf ${ins.confidence}`, `${ins.confidence} confidence`));
    card.append(h, el('p', null, ins.detail));

    if (ins.thinEvidence) card.append(el('p', 'thin', `Thin evidence — ${ins.thinEvidence}`));

    const ev = el('div', 'evidence');
    ev.append(el('strong', null, `Based on ${ins.evidenceIds.length} entr${ins.evidenceIds.length > 1 ? 'ies' : 'y'}:`));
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
    btn.addEventListener('click', () => onChallenge(ins));
    row.append(btn);
    card.append(row);

    list.append(card);
  }
}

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
    const box = el('div', 'goal');
    box.append(el('h4', null, g.goal), el('p', null, g.why));
    box.append(el('p', 'muted', `First step this week: ${g.firstStep}`));
    const ol = el('ol');
    g.milestones.forEach((m) => ol.append(el('li', null, m)));
    box.append(ol);
    box.append(el('p', 'thin', `Most likely way this fails — ${g.risk}`));
    out.append(box);
  }

  const drop = el('div', 'goal');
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
  button.textContent = busy ? 'Working…' : idleLabel;
}
