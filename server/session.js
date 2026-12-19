/**
 * Sign-in. The right username and password are exchanged for a signed cookie that lasts a week.
 * Page scripts cannot read the cookie, and nobody can make one without the server's key.
 */
const COOKIE = 'yearlens_session';
const WEEK = 7 * 24 * 60 * 60;   // seconds

const bytes = (text) => new TextEncoder().encode(text);
const toHex = (buffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

const cookie = (value, maxAge) => `${COOKIE}=${value}; Path=/api; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

/** Capitals and stray spaces in a username are forgiven, as phones add them. A password must be exact. */
const loginText = ({ username, password }) => JSON.stringify([String(username).trim().toLowerCase(), password]);

export function createSessions({ username, password, secret }, now = Date.now) {
  if (!username || !password || !secret) throw new Error('Set LOGIN_USER, LOGIN_PASSWORD and SESSION_KEY.');
  const key = crypto.subtle.importKey('raw', bytes(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  const sign = async (text) => crypto.subtle.sign('HMAC', await key, bytes(text));
  // verify() takes the same time however close a guess is, so timing gives nothing away.
  const verify = async (signature, text) => crypto.subtle.verify('HMAC', await key, signature, bytes(text));

  return {
    /** The cookie to set if the login is right, otherwise null. */
    async start(login) {
      if (!await verify(await sign(loginText({ username, password })), loginText(login))) return null;
      const expires = String(now() + WEEK * 1000);
      return cookie(`${expires}.${toHex(await sign(expires))}`, WEEK);
    },

    async isValid(request) {
      const found = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]+)`).exec(request.headers.get('cookie') ?? '');
      return Boolean(found) && Number(found[1]) > now() && verify(fromHex(found[2]), found[1]);
    },

    end: () => cookie('', 0),
  };
}
