import { pkDayStart } from './useTodayKm';

// Playback data (route, trips, stops) kept for a few minutes, so a playback opened right after a
// vehicle was chosen on the live map (where it is loaded in the background) shows at once. The
// three parts load side by side; the route is drawn as soon as it is there.

const TTL_MS = 3 * 60 * 1000;
const MAX_ENTRIES = 12;
const cache = new Map();

const get = (kind, query) =>
  fetch(`api/reports/${kind}?${query}`, { headers: { Accept: 'application/json' } }).then(
    async (response) => {
      if (!response.ok) throw new Error((await response.text()) || response.statusText);
      return response.json();
    },
  );

// "today" requests end at "now": they share one entry per vehicle and day
const keyOf = (deviceId, from, to) => {
  const today = from.getTime() === pkDayStart().getTime() && Date.now() - to.getTime() < TTL_MS;
  return today
    ? `${deviceId}:today:${from.getTime()}`
    : `${deviceId}:${from.getTime()}:${to.getTime()}`;
};

export const loadPlayback = (deviceId, from, to, { fresh = false } = {}) => {
  const key = keyOf(deviceId, from, to);
  const known = cache.get(key);
  if (!fresh && known && Date.now() - known.at < TTL_MS) return known;
  const query = new URLSearchParams({
    deviceId,
    from: from.toISOString(),
    to: to.toISOString(),
  }).toString();
  const entry = {
    at: Date.now(),
    route: get('route', query),
    trips: get('trips', query),
    stops: get('stops', query),
  };
  // a failed load is not kept
  Promise.all([entry.route, entry.trips, entry.stops]).catch(() => cache.delete(key));
  cache.set(key, entry);
  while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  return entry;
};

// today's playback of a vehicle, loaded quietly in the background
export const prefetchToday = (deviceId) => {
  if (!deviceId) return;
  try {
    const entry = loadPlayback(deviceId, pkDayStart(), new Date());
    [entry.route, entry.trips, entry.stops].forEach((p) => p.catch(() => {}));
  } catch {
    // ignored: the playback page loads it itself
  }
};
