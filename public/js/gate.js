// Runs before the page is drawn, so a signed-in visitor never sees the sign-in screen flash by.
// This only picks the screen. The server checks the session itself on every request.
try {
  if (localStorage.getItem('yearlens:signed-in')) document.documentElement.classList.add('signed-in');
} catch { /* storage is blocked, so start on the sign-in screen */ }
