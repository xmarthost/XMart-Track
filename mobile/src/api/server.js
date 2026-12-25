import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { logError } from '../state/log';

const SESSION_KEY = 'xm_session';
let base = (Constants.expoConfig?.extra?.server || 'https://xmarttrack.site').replace(/\/+$/, '');

export const getBase = () => base;
export const setBase = (url) => {
  base = url.trim().replace(/\/+$/, '');
};

const shortPath = (path) => path.split('?')[0];

// Every request has a time limit so a stalled connection never leaves a screen waiting forever.
// signed out on the server (app just opened, or the server restarted): sign in again once with the saved
// token, shared by all requests that fail at the same moment
let relogin = null;
async function signInAgain() {
  if (!relogin) {
    relogin = (async () => {
      try {
        const saved = await SecureStore.getItemAsync(SESSION_KEY);
        const token = saved ? JSON.parse(saved).token : null;
        if (!token) return false;
        const response = await fetch(`${base}/api/session?token=${encodeURIComponent(token)}`, {
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        return response.ok;
      } catch {
        return false;
      } finally {
        setTimeout(() => {
          relogin = null;
        }, 2000);
      }
    })();
  }
  return relogin;
}

// a short message for the screen: the first line of the server's answer, never a whole Java stack trace
const shortMessage = (text, status) => {
  const first = String(text || '').split('\n')[0].trim();
  const clean = first.replace(/^[\w.$]+(Exception|Error):\s*/, '');
  if (!clean || /^<|<html/i.test(clean)) return `HTTP ${status}`;
  return clean.slice(0, 200);
};

export async function api(path, { timeout = 20000, raw = false, retried = false, ...options } = {}) {
  let response;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    response = await fetch(`${base}/${path}`, {
      credentials: 'include',
      signal: controller.signal,
      ...options,
      headers: { Accept: 'application/json', ...(options.headers || {}) },
    });
  } catch (error) {
    const reason = controller.signal.aborted ? new Error(`timeout after ${timeout / 1000} s`) : error;
    logError('api', `${options.method || 'GET'} ${shortPath(path)} network error:`, reason);
    throw reason;
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 401 && !retried && !path.startsWith('api/session') && (await signInAgain())) {
    return api(path, { timeout, raw, retried: true, ...options });
  }
  if (!response.ok) {
    const text = await response.text();
    logError('api', `${options.method || 'GET'} ${shortPath(path)} HTTP ${response.status}`, text.slice(0, 200));
    const error = new Error(response.status === 401 ? 'Signed out. Pull down to try again.' : shortMessage(text, response.status));
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return null;
  if (raw) return response.text();
  const type = response.headers.get('content-type') || '';
  return type.includes('json') ? response.json() : response.text();
}

const form = (values) =>
  Object.entries(values)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

// Logs in, then keeps a long-lived token in secure storage so the app reopens signed in.
export async function login(server, email, password) {
  setBase(server);
  const formHeaders = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const user = await api('api/session', {
    method: 'POST',
    headers: formHeaders,
    body: form({ email, password }),
  });
  try {
    const expiration = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
    // raw: the server sends the token as plain text but labels it JSON, so reading it as JSON failed
    // and the app never had a token (the video player then got error 401)
    const token = await api('api/session/token', {
      raw: true,
      method: 'POST',
      headers: formHeaders,
      body: form({ expiration }),
    });
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ server: base, token }));
  } catch {
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ server: base }));
  }
  return user;
}

// New customer account (only when the server allows sign-up), then signs in.
export async function register(server, name, email, password) {
  setBase(server);
  await api('api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  return login(server, email, password);
}

// Server settings that can be read before signing in (sign-up allowed, title).
export async function publicServer(server) {
  const response = await fetch(`${server.trim().replace(/\/+$/, '')}/api/server`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function restoreSession() {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return null;
  const { server, token } = JSON.parse(raw);
  if (server) setBase(server);
  try {
    return await api(token ? `api/session?token=${encodeURIComponent(token)}` : 'api/session');
  } catch {
    return null;
  }
}

export const hasSavedSession = async () => Boolean(await SecureStore.getItemAsync(SESSION_KEY).catch(() => null));

// Like restoreSession, but only a refused login gives null; no network (offline) throws, so the app
// keeps the saved vehicles on the screen instead of signing out.
export async function checkSession() {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  if (!raw) return null;
  const { server, token } = JSON.parse(raw);
  if (server) setBase(server);
  try {
    return await api(token ? `api/session?token=${encodeURIComponent(token)}` : 'api/session');
  } catch (error) {
    if (error.status === 401 || error.status === 404) return null;
    throw error;
  }
}

// Dealer / admin: enter a customer's account (like WanWay), or go back with the own account's id. The
// server remembers in the session who signed in, so going back always works.
export const switchTo = (userId) => api(`api/xmart/account/switch/${userId}`, { method: 'POST' });

export async function logout() {
  try {
    await api('api/session', { method: 'DELETE' });
  } catch {
    // already signed out
  }
  await SecureStore.deleteItemAsync(SESSION_KEY);
}

export const socketUrl = () => `${base.replace(/^http/, 'ws')}/api/socket`;

// JSON request helper for create/update/delete calls.
export const apiJson = (path, method, body) =>
  api(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

// login for the video player and pictures (they do not share the app's cookies): a fresh token from the
// current session, so an old or missing saved token does not stop them (error 401)
export async function freshToken() {
  try {
    const expiration = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
    // raw: the server sends the token as plain text but labels it JSON, so reading it as JSON failed
    // and the app never had a token (the video player then got error 401)
    const token = await api('api/session/token', {
      raw: true,
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ expiration }),
    });
    if (token && typeof token === 'string') {
      // keep it for the next start too (the saved one may be missing or no longer valid)
      SecureStore.setItemAsync(SESSION_KEY, JSON.stringify({ server: base, token })).catch(() => {});
      return token.trim();
    }
  } catch {
    // no session: fall back to the saved token
  }
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    return (raw && JSON.parse(raw).token) || null;
  } catch {
    return null;
  }
}

export async function freshAuthHeaders() {
  const token = await freshToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function authHeaders() {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    const token = raw ? JSON.parse(raw).token : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}
