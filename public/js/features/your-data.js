/** Which year is on screen, and adding to your own: files, samples and typed notes. */
import { fromJson, fromText, readFiles } from '../ingest.js';
import { addEntries, clearSession, getState, openSession, set } from '../store.js';
import { describe } from '../summary.js';
import * as ui from '../ui.js';
import { LIMITS } from '../../shared/limits.js';
import { drawResults } from './results.js';

const { $ } = ui;

const SAMPLES = ['journal.md', 'invoices.csv', 'calendar.ics', 'retrospectives.json'];

/* ---------- what is on screen ---------- */

function redrawPrivacy() {
  ui.renderOverview();
  ui.renderShare();
  ui.renderSteps();
}

export function drawAll(message = '', options = {}) {
  ui.dismissWorking();   // it belongs to the data that was on screen before
  ui.renderSource();
  ui.renderOverview();
  ui.renderEntries({ onPrivacyChange: redrawPrivacy });
  drawResults();
  ui.renderChat();
  for (const status of ['#analysisStatus', '#planStatus', '#storyStatus']) ui.note(status, '');
  ui.note('#entryStatus', message, options);
  ui.animate(ui.openPanel());
}

function switchTo(session, message) {
  openSession(session);
  drawAll(message);
}

/** The demo year goes through the same reader as an uploaded file. */
export async function loadDemo() {
  if (getState('demo').entries.length) return;
  const res = await fetch('data/demo-year.json');
  addEntries(fromJson(await res.text(), 'Demo'), 'demo');
}

/* ---------- adding to your own data ---------- */

/** What happened, in one line: how much was added, what was assumed, and what to do next. */
function summaryOf(count, entries, skipped) {
  const all = getState();
  const undated = entries.filter((e) => e.undated).length;
  return [
    count ? `Added ${count} ${count === 1 ? 'entry' : 'entries'}. ${describe(all.entries)}` : 'These entries are already in your data.',
    all.entries.length === LIMITS.maxEntries && `Only the first ${LIMITS.maxEntries} entries are kept.`,
    count && undated && `${undated} had no date and ${undated === 1 ? 'is' : 'are'} placed at 1 July.`,
    skipped.length && `${skipped.length} ${skipped.length === 1 ? 'file' : 'files'} could not be read: see the Entries tab.`,
    !all.insights.length && 'Next, press Analyse my year.',
  ].filter(Boolean).join(' ');
}

/** Uploads and notes always go to "Your data". The demo is never changed. */
function addOwn(entries, skipped = []) {
  openSession('own');
  const count = addEntries(entries);
  set({ skipped });
  ui.closeUpload();
  drawAll(summaryOf(count, entries, skipped));
  ui.showTab('data');
  window.scrollTo({ top: 0 });
}

function addNote() {
  const box = $('#pasteBox');
  const entries = fromText(box.value.slice(0, LIMITS.maxPasteChars), 'Your notes');
  if (!entries.length) { box.focus(); return; }
  box.value = '';
  addOwn(entries);
}

/** Long enough to see what is happening, short enough not to wait for. */
const STEP_MS = 320;
const pause = () => new Promise((resolve) => { setTimeout(resolve, STEP_MS); });

async function readAndAdd(files) {
  const { entries, skipped } = await readFiles(files.slice(0, LIMITS.maxFiles));
  if (entries.length) addOwn(entries, skipped);
  else ui.showUploadError(skipped.map(({ name, reason }) => `${name}: ${reason}.`).join(' '));
}

async function upload(files) {
  if (!files.length) return;
  ui.openUpload();
  ui.showReading(files.length);
  await pause();
  await readAndAdd(files);
}

/** The samples go through the same reader as any other file, ticked off one at a time. */
async function trySamples() {
  const files = [];
  try {
    for (const name of SAMPLES) {
      ui.showSampleProgress(SAMPLES, files.length);
      const [res] = await Promise.all([fetch(`samples/${name}`), pause()]);
      if (!res.ok) throw new Error(name);
      files.push(new File([await res.blob()], name));
    }
    ui.showSampleProgress(SAMPLES, files.length);
    await pause();
    await readAndAdd(files);
  } catch {
    ui.showUploadError('The samples could not be loaded. Please check your connection and try again.');
  }
}

export function initYourData() {
  ui.initUpload({ onFiles: upload, onSamples: trySamples });
  ui.onChartSizeChange(ui.renderOverview);
  $('#addPaste').addEventListener('click', addNote);
  $('#useDemo').addEventListener('click', () => switchTo('demo'));
  $('#useOwn').addEventListener('click', () => (getState('own').entries.length ? switchTo('own') : ui.openUpload()));
  $('#clearOwn').addEventListener('click', () => {
    clearSession('own');
    switchTo('demo', 'Your data was removed from this browser. Showing the demo again.');
  });
}
