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
export async function api(path, { timeout = 20000, raw = false, ...options } = {}) {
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
  if (!response.ok) {
    const text = await response.text();
    logError('api', `${options.method || 'GET'} ${shortPath(path)} HTTP ${response.status}`, text.slice(0, 200));
    throw new Error(text || `HTTP ${response.status}`);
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
    const token = await api('api/session/token', {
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

// Dealer / admin: enter a customer's account (like WanWay). The server switches this session to the
// customer; everything after it (vehicles, commands, settings) is done as that customer.
export const loginAs = (userId) => api(`api/session/${userId}`);

// Back to the account that signed in on this phone (its saved token), after loginAs.
export async function resumeOwnAccount() {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);
  const { token } = raw ? JSON.parse(raw) : {};
  if (!token) throw new Error('Please sign in again to go back to your account.');
  return api(`api/session?token=${encodeURIComponent(token)}`);
}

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
