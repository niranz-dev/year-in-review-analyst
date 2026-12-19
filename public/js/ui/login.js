/** The sign-in screen. gate.js picks the first screen; this moves between the two after that. */
import { $, setBusy, setText } from './dom.js';

export const showApp = () => document.documentElement.classList.add('signed-in');

export function showLogin(message = '') {
  document.documentElement.classList.remove('signed-in');
  setText('#loginError', message);
  window.scrollTo(0, 0);
}

function togglePassword() {
  const hidden = $('#password').type === 'password';
  $('#password').type = hidden ? 'text' : 'password';
  setText('#showPassword .word', hidden ? 'Hide' : 'Show');
}

export function initLogin({ onSubmit }) {
  $('#showPassword').addEventListener('click', togglePassword);
  $('#loginForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    setText('#loginError', '');
    setBusy($('#signIn'), true, 'Signing in…');
    try {
      await onSubmit($('#username').value, $('#password').value);
    } catch (err) {
      setText('#loginError', err.message);
    } finally {
      setBusy($('#signIn'), false, 'Sign in');
    }
  });
}
