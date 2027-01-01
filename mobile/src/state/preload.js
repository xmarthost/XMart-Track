import { useEffect, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import { api } from '../api/server';
import { roadApi } from '../api/road';
import { phoneVoices } from './voiceText';

// Answers that screens need at once (server settings, road alert switches, AI voice settings): kept in
// memory and in a file, loaded right after sign-in, so a screen opens with the right switches and
// refreshes quietly instead of showing "off" for a second and then changing.
const FILE = `${FileSystem.documentDirectory || ''}preload.json`;
const values = {};
const pending = {};
const listeners = {};
let restored = null;
let saveTimer = null;

const save = () => {
  if (!FileSystem.documentDirectory) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    FileSystem.writeAsStringAsync(FILE, JSON.stringify(values)).catch(() => {});
  }, 500);
};

// the saved answers from the last app start (call once at start, before the first screen needs them)
export function restorePreload() {
  if (!restored) {
    restored = (async () => {
      try {
        if (!FileSystem.documentDirectory) return;
        const saved = JSON.parse(await FileSystem.readAsStringAsync(FILE));
        Object.entries(saved || {}).forEach(([key, value]) => {
          if (values[key] === undefined) values[key] = value;
        });
      } catch {
        // nothing saved yet
      }
    })();
  }
  return restored;
}

// signing out / another account: nothing of the previous account may show
export function clearPreload() {
  Object.keys(values).forEach((key) => delete values[key]);
  if (FileSystem.documentDirectory) FileSystem.deleteAsync(FILE, { idempotent: true }).catch(() => {});
}

export const peek = (key) => values[key];

export function put(key, value) {
  values[key] = value;
  (listeners[key] || new Set()).forEach((listener) => listener(value));
  save();
}

// the fresh answer (one request at a time per key); the saved one stays until it arrives
export function refresh(key, loader) {
  if (!pending[key]) {
    pending[key] = Promise.resolve()
      .then(loader)
      .then((value) => {
        put(key, value);
        return value;
      })
      .finally(() => {
        delete pending[key];
      });
  }
  return pending[key];
}

export function subscribe(key, listener) {
  (listeners[key] = listeners[key] || new Set()).add(listener);
  return () => listeners[key].delete(listener);
}

// the value at once (saved) and again when the fresh answer comes
export function usePreloaded(key, loader) {
  const [value, setValue] = useState(() => values[key]);
  useEffect(() => {
    const stop = subscribe(key, setValue);
    if (values[key] !== undefined) setValue(values[key]);
    refresh(key, loader).catch(() => {});
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value;
}

export const loaders = {
  server: () => api('api/server'),
  // the account's alert switches (Me -> Alert settings), kept per account as alerts-<user id>
  alerts: () => Promise.all([api('api/notifications'), api('api/notifications/notificators')]),
  roadFeatures: () => roadApi.features(),
  phoneVoices: () => phoneVoices(),
  // administrator only
  roadSettings: () => roadApi.settings(),
  voiceCloud: () => api('api/xmart/voice/cloud'),
  cloudVoices: () => api('api/xmart/voice/cloud/voices'),
};

// km driven today (Pakistan day is the phone's day) for up to 100 vehicles in one request: the vehicle card
// shows "Today mileage" at once; the card refreshes its own vehicle when opened
export const todayStart = () => {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  return from;
};
export async function loadTodayKm(deviceIds) {
  const from = todayStart();
  const ids = deviceIds.slice(0, 100).map((id) => `deviceId=${id}`).join('&');
  const values = {};
  if (ids) {
    const rows = await api(`api/reports/summary?${ids}&from=${from.toISOString()}&to=${new Date().toISOString()}`, { timeout: 30000 });
    (rows || []).forEach((row) => {
      values[row.deviceId] = row.distance;
    });
  }
  return { day: from.getTime(), values };
}
export const todayKmOf = (deviceId) => {
  const saved = values.todayKm;
  return saved && saved.day === todayStart().getTime() ? saved.values?.[deviceId] ?? null : null;
};
export function keepTodayKm(deviceId, distance) {
  const day = todayStart().getTime();
  const saved = values.todayKm?.day === day ? values.todayKm : { day, values: {} };
  put('todayKm', { day, values: { ...saved.values, [deviceId]: distance } });
}

// right after sign-in (in the background): what the settings screens show first
export function warmUp(admin, userId) {
  if (userId) refresh(`alerts-${userId}`, loaders.alerts).catch(() => {});
  const keys = ['server', 'roadFeatures', 'phoneVoices', ...(admin ? ['roadSettings', 'voiceCloud'] : [])];
  keys.forEach((key) => refresh(key, loaders[key]).catch(() => {}));
  if (admin) {
    refresh('voiceCloud', loaders.voiceCloud)
      .then((cloud) => cloud?.hasKey && cloud.provider !== 'off' && refresh('cloudVoices', loaders.cloudVoices))
      .catch(() => {});
  }
}
