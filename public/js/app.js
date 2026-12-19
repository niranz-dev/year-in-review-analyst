/** Start-up: connect each part of the page, then draw the last visit or the demo. */
import { status, useModel } from './api.js';
import { initAsk } from './features/ask.js';
import { initResults, onTabOpen } from './features/results.js';
import { enter, initSignIn } from './features/sign-in.js';
import { drawAll, initYourData, loadDemo } from './features/your-data.js';
import { flush, isSignedIn, load, loadModel, save, saveModel } from './persistence.js';
import { restore, watch } from './store.js';
import * as ui from './ui.js';

/** Show the real state of the connection, and let the user pick which Gemini model answers. */
async function connect() {
  const ai = await status().catch(() => ({ connected: false }));
  const remembered = ai.models?.find((m) => m.id === loadModel());
  const chosen = (remembered ?? ai.models?.[0])?.id;
  useModel(chosen);
  ui.renderAi(ai, { chosen, onChoose: (id) => { useModel(id); saveModel(id); } });
}

initSignIn();
initYourData();
initResults();
initAsk();
ui.initTabs({ onOpen: onTabOpen });
ui.initAi();
ui.initWorking();
connect();

const saved = load();
if (saved) restore(saved);
watch(save);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
try {
  await loadDemo();
  drawAll();
} catch {
  drawAll('The demo data could not be loaded. You can still upload your own files.', { error: true });
}
ui.$('#main').classList.remove('loading');
if (isSignedIn()) enter();
