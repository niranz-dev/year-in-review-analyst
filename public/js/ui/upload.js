/** The upload dialog: drop zone, file guide and samples. */
import { $, setText } from './dom.js';

const dialog = () => $('#uploadDialog');

export function openUpload() {
  setText('#uploadError', '');
  if (!dialog().open) dialog().showModal();
}

export const closeUpload = () => dialog().close();

/** Nothing could be read, so the dialog stays open and says why. */
export function showUploadError(message) {
  openUpload();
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
