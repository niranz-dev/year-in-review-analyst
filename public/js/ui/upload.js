/** The upload dialog: drop zone, file guide and samples. */
import { $, el, icon, setBusy, setText } from './dom.js';

const dialog = () => $('#uploadDialog');

const CHOOSE = 'Drop files here, or click to choose';

/** While files are being read, the drop zone says so and takes no more. */
export function showReading(count) {
  const reading = count > 0;
  $('#dropZone').classList.toggle('busy', reading);
  $('#fileInput').disabled = reading;
  setText('#dropText', reading ? `Reading ${count === 1 ? 'your file' : `${count} files`}…` : CHOOSE);
}

/** Tick the samples off one by one. `done` is how many have been read so far. */
export function showSampleProgress(names, done) {
  setBusy($('#trySamples'), true, 'Adding sample data…');
  $('#sampleProgress').replaceChildren(...names.map((name, i) => {
    const state = i < done ? 'read' : i === done ? 'now' : 'next';
    return el('li', state, el('span', 'mark-dot', state === 'read' ? icon('check') : null), name);
  }));
}

function reset() {
  setText('#uploadError', '');
  showReading(0);
  setBusy($('#trySamples'), false, 'Try the samples now');
  $('#sampleProgress').replaceChildren();
}

export function openUpload() {
  if (dialog().open) return;
  reset();
  dialog().showModal();
}

export const closeUpload = () => dialog().close();

/** Nothing could be read, so the dialog stays open and says why. */
export function showUploadError(message) {
  openUpload();
  reset();
  setText('#uploadError', message);
}

export function initUpload({ onFiles, onSamples }) {
  for (const opener of document.querySelectorAll('[data-open-upload]')) opener.addEventListener('click', openUpload);
  $('#closeUpload').addEventListener('click', closeUpload);
  dialog().addEventListener('click', (ev) => { if (ev.target === dialog()) closeUpload(); });
  $('#trySamples').addEventListener('click', onSamples);

  $('#fileInput').addEventListener('change', ({ target }) => {
    const files = [...target.files];
    target.value = '';
    onFiles(files);
  });

  // Files can be dropped anywhere. Without this the browser would leave the page to open them.
  const highlight = (on) => $('#dropZone').classList.toggle('over', on);
  document.addEventListener('dragover', (ev) => { ev.preventDefault(); highlight(true); });
  document.addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) highlight(false); });
  document.addEventListener('drop', (ev) => {
    ev.preventDefault();
    highlight(false);
    if (ev.dataTransfer.files.length) onFiles([...ev.dataTransfer.files]);
  });
}
