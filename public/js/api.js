/** Calls to our own server, which holds the connection to Gemini. */

let model;                  // chosen in the header; unset means the server's default
let answeredBy = 'Gemini';
let signedOut = () => {};

export const useModel = (id) => { model = id; };

/** Hears when the server no longer accepts this visitor's sign-in. */
export const onSignedOut = (listener) => { signedOut = listener; };

/** The model that wrote the most recent result. */
export const lastModel = () => answeredBy;

/** Whether Gemini is reachable right now, and the models on offer. */
export const status = async () => (await fetch('/api/status')).json();

export async function request(task, body) {
  let res;
  try {
    res = await fetch(`/api/${task}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, model }),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && task !== 'login') signedOut();
  if (!res.ok) throw new Error(data.error ?? `The server returned an error (${res.status}).`);
  answeredBy = data.answeredBy ?? answeredBy;
  return data;
}

export const signIn = (username, password) => request('login', { username, password });
export const signOut = () => request('logout');
