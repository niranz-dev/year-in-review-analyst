/** Signing in and out, and the tour for someone here for the first time. */
import { onSignedOut, signIn, signOut } from '../api.js';
import { saveSignedIn, saveTourSeen, tourSeen } from '../persistence.js';
import * as ui from '../ui.js';

const TOUR_DELAY_MS = 1300;   // lets the opening numbers settle first

let tourTimer;

/** Show the dashboard, and show a first-time visitor around. */
export function enter() {
  ui.showApp();
  ui.animate(ui.openPanel());
  if (!tourSeen()) tourTimer = setTimeout(ui.startTour, TOUR_DELAY_MS);
}

function leave(message) {
  clearTimeout(tourTimer);
  saveSignedIn(false);
  ui.showLogin(message);
}

export function initSignIn() {
  ui.initTour({ onEnd: saveTourSeen });
  ui.initLogin({
    onSubmit: async (username, password) => {
      await signIn(username, password);
      saveSignedIn(true);
      enter();
    },
  });
  ui.$('#signOut').addEventListener('click', async () => {
    await signOut().catch(() => {});   // when offline, the cookie still runs out by itself
    leave();
  });
  onSignedOut(() => leave('Your sign-in has ended. Please sign in again.'));
}
