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

export function prefetchPlayback(deviceId) {
  if (!deviceId) return;
  const data = playbackData(deviceId, pkDayKey(Date.now()));
  Object.values(data).forEach((p) => p.catch(() => {}));
}
