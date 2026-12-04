// Sign-in for the admin area (/admin/). A passkey (or, while it is turned on, the PIN) gives a
// sign-in token that lasts 12 hours. The token is kept for this tab only (sessionStorage) and is
// sent as `pin` to every admin function; the database accepts either (private.check_pin).
import { CONFIG } from '/js/config.js';

const KEY = 'mydes-admin';
export const HEADERS = { apikey: CONFIG.supabaseAnonKey, Authorization: `Bearer ${CONFIG.supabaseAnonKey}` };

export function session() {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (s && s.token && new Date(s.expires_at) > new Date()) return s;
  } catch (e) { /* storage blocked */ }
  return null;
}

export function saveSession(s) {
  try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: lasts this page only */ }
  current = s;
}

export function clearSession() {
  try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  current = null;
}

let current = session();
export const token = () => (current && current.token) || '';

// Pages other than /admin/ await this first; it sends signed-out visitors to the sign-in page
// and never resolves for them, so the rest of the page script does not run.
export function requireSession() {
  current = session();
  if (current) return Promise.resolve(current);
  location.replace(`/admin/?next=${encodeURIComponent(location.pathname)}`);
  return new Promise(() => {});
}

// An expired or removed sign-in shows as an error; send the person back to sign in.
export function signedOutError(msg) {
  return /expired|Sign in again|PIN/i.test(msg);
}

export async function rpc(name, body = {}, pin = token()) {
  const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin, ...body })
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || 'The server did not answer. Try again.');
  if (data && data.error) {
    if (pin === token() && /expired|Sign in again/i.test(data.error)) {
      clearSession();
      if (location.pathname !== '/admin/') location.replace('/admin/');
    }
    throw new Error(data.error);
  }
  return data;
}

// ---------- Passkeys ----------
const b64 = {
  toBuf: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)).buffer,
  from: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
};

export const passkeysWork = () => !!(window.PublicKeyCredential && navigator.credentials);

async function call(action, body) {
  const res = await fetch(`${CONFIG.supabaseUrl}/functions/v1/admin-auth`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...body })
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.error) throw new Error((data && data.error) || 'The server did not answer. Try again.');
  return data;
}

function cancelled(e) {
  return e && (e.name === 'NotAllowedError' || e.name === 'AbortError');
}

// Sets up a passkey on this device. Proof is the PIN, an invite code, or the current sign-in.
export async function addPasskey({ name, pin, invite }) {
  const { options, challengeId } = await call('register-options', { name, pin, invite });
  const publicKey = {
    ...options,
    challenge: b64.toBuf(options.challenge),
    user: { ...options.user, id: b64.toBuf(options.user.id) },
    excludeCredentials: (options.excludeCredentials || []).map((c) => ({ ...c, id: b64.toBuf(c.id) }))
  };
  let cred;
  try {
    cred = await navigator.credentials.create({ publicKey });
  } catch (e) {
    if (e && e.name === 'InvalidStateError') throw new Error('This device already has a passkey here. Use "Sign in with a passkey".');
    if (cancelled(e)) throw new Error('Passkey setup was cancelled.');
    throw e;
  }
  const r = cred.response;
  const response = {
    id: cred.id,
    rawId: b64.from(cred.rawId),
    type: cred.type,
    clientExtensionResults: cred.getClientExtensionResults(),
    authenticatorAttachment: cred.authenticatorAttachment || undefined,
    response: {
      clientDataJSON: b64.from(r.clientDataJSON),
      attestationObject: b64.from(r.attestationObject),
      transports: r.getTransports ? r.getTransports() : []
    }
  };
  const s = await call('register-verify', { challengeId, response });
  saveSession(s);
  return s;
}

export async function signInWithPasskey() {
  const { options, challengeId } = await call('login-options', {});
  let cred;
  try {
    cred = await navigator.credentials.get({ publicKey: { ...options, challenge: b64.toBuf(options.challenge) } });
  } catch (e) {
    if (cancelled(e)) throw new Error('Sign-in was cancelled.');
    throw e;
  }
  const r = cred.response;
  const response = {
    id: cred.id,
    rawId: b64.from(cred.rawId),
    type: cred.type,
    clientExtensionResults: cred.getClientExtensionResults(),
    authenticatorAttachment: cred.authenticatorAttachment || undefined,
    response: {
      clientDataJSON: b64.from(r.clientDataJSON),
      authenticatorData: b64.from(r.authenticatorData),
      signature: b64.from(r.signature),
      userHandle: r.userHandle ? b64.from(r.userHandle) : undefined
    }
  };
  const s = await call('login-verify', { challengeId, response });
  saveSession(s);
  return s;
}

export async function signOut() {
  try { await rpc('admin_sign_out'); } catch (e) { /* already gone */ }
  clearSession();
  location.replace('/admin/');
}

export function toast(text) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600);
}
