/** Calls to our own server, which holds the connection to Gemini. */

export async function request(task, body) {
  let res;
  try {
    res = await fetch(`/api/${task}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `The server returned an error (${res.status}).`);
  return data;
}

/** "google/gemini-3.8-flash" becomes "Gemini 3.8 Flash". */
export async function engineName() {
  const { model } = await fetch('/api/status').then((res) => res.json());
  return model.split('/').at(-1).split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}
