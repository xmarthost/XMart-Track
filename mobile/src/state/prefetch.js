import { api } from '../api/server';
import { pkDayKey, pkDayStart } from '../components/PlaybackCalendar';

// Small cache for the playback data: today's track of a vehicle is loaded in the background when the
// vehicle is opened, so Playback shows it at once. Answers are kept for a short time only.
const cache = new Map(); // path -> { time, promise }
const TODAY_MS = 60 * 1000;
const PAST_MS = 10 * 60 * 1000;

export function cachedApi(path, maxAge, options) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.time < maxAge) return hit.promise;
  const promise = api(path, options);
  cache.set(path, { time: Date.now(), promise });
  promise.catch(() => cache.delete(path));
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return promise;
}

export const playbackQuery = (deviceId, day) => {
  const from = pkDayStart(day);
  const to = new Date(from.getTime() + 864e5 - 1);
  return `deviceId=${deviceId}&from=${from.toISOString()}&to=${to.toISOString()}`;
};

export const playbackMaxAge = (day) => (day === pkDayKey(Date.now()) ? TODAY_MS : PAST_MS);

// the three requests Playback makes for a day
export function playbackData(deviceId, day) {
  const query = playbackQuery(deviceId, day);
  const maxAge = playbackMaxAge(day);
  const long = { timeout: 60000 };
  return {
    track: cachedApi(`api/xmart/track?${query}`, maxAge, long),
    trips: cachedApi(`api/reports/trips?${query}`, maxAge, long),
    stops: cachedApi(`api/reports/stops?${query}`, maxAge, long),
  };
}

// km driven on each Pakistan day of a month ("2026-12"): Map day key -> km, for the playback calendar
export function monthKm(deviceId, month) {
  const [y, m] = month.split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0');
  const from = pkDayStart(`${month}-01`);
  const to = new Date(pkDayStart(`${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}-01`).getTime() - 1);
  if (from.getTime() > Date.now()) return Promise.resolve(new Map());
  const current = month === pkDayKey(Date.now()).slice(0, 7);
  const path = `api/reports/summary?deviceId=${deviceId}&from=${from.toISOString()}&to=${to.toISOString()}&daily=true`;
  return cachedApi(path, current ? 2 * 60 * 1000 : 30 * 60 * 1000, { timeout: 60000 }).then((days) => {
    const result = new Map();
    (days || []).forEach((d) => {
      if (!d.startTime) return;
      const key = pkDayKey(d.startTime);
      result.set(key, (result.get(key) || 0) + (d.distance || 0) / 1000);
    });
    return result;
  });
}

export function prefetchPlayback(deviceId) {
  if (!deviceId) return;
  const data = playbackData(deviceId, pkDayKey(Date.now()));
  Object.values(data).forEach((p) => p.catch(() => {}));
  // the calendar that opens first in Playback: this month's km per day
  monthKm(deviceId, pkDayKey(Date.now()).slice(0, 7)).catch(() => {});
}
