import { useEffect, useReducer, useRef } from 'react';

// Smooth live movement: the tracker sends a fix every few seconds; instead of jumping there, each
// vehicle glides from where it is shown to the new fix at an even speed, taking about as long as the
// fixes take to arrive. Long jumps (tracker was off, GPS error) and old fixes are put straight on the
// map. The car turns toward where it is going.

const MIN_MS = 1000;
const MAX_MS = 20000;
const JUMP_M = 2000;
const STALE_MS = 120000;

const toRad = (d) => (d * Math.PI) / 180;

export const distanceM = (lat1, lon1, lat2, lon2) => {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const bearing = (lat1, lon1, lat2, lon2) => {
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

const ease = (t) => t; // even speed, like a car on a road

const pointAt = (anim, now) => {
  const t = Math.min(1, Math.max(0, (now - anim.start) / anim.duration));
  const k = ease(t);
  return {
    latitude: anim.fromLat + (anim.toLat - anim.fromLat) * k,
    longitude: anim.fromLon + (anim.toLon - anim.fromLon) * k,
    done: t >= 1,
  };
};

const useGlide = (positions, enabled = true) => {
  const anims = useRef(new Map()); // deviceId -> animation
  const [, tick] = useReducer((x) => x + 1, 0);

  // a new fix starts a glide from the shown point
  useEffect(() => {
    if (!enabled) return;
    const now = Date.now();
    positions.forEach((p) => {
      const key = `${p.latitude}:${p.longitude}`;
      const known = anims.current.get(p.deviceId);
      if (known?.key === key) return;
      if (!known) {
        anims.current.set(p.deviceId, {
          key,
          at: now,
          gap: null,
          start: now,
          duration: 1,
          fromLat: p.latitude,
          fromLon: p.longitude,
          toLat: p.latitude,
          toLon: p.longitude,
          heading: p.course,
        });
        return;
      }
      const shown = pointAt(known, now);
      const moved = distanceM(shown.latitude, shown.longitude, p.latitude, p.longitude);
      const fixAge = p.fixTime ? now - new Date(p.fixTime).getTime() : 0;
      const jump = moved > JUMP_M || now - known.at > STALE_MS || fixAge > STALE_MS;
      const raw = Math.min(MAX_MS, Math.max(MIN_MS, now - known.at));
      const gap = known.gap ? known.gap * 0.6 + raw * 0.4 : raw;
      const duration = jump ? 1 : Math.min(MAX_MS, Math.max(MIN_MS, Math.max(raw, gap) * 1.05));
      anims.current.set(p.deviceId, {
        key,
        at: now,
        gap: jump ? known.gap : gap,
        start: now,
        duration,
        fromLat: jump ? p.latitude : shown.latitude,
        fromLon: jump ? p.longitude : shown.longitude,
        toLat: p.latitude,
        toLon: p.longitude,
        heading:
          moved > 3
            ? bearing(shown.latitude, shown.longitude, p.latitude, p.longitude)
            : known.heading,
      });
    });
    tick();
  }, [positions, enabled]);

  // frames while something is gliding (fewer frames for big fleets)
  useEffect(() => {
    if (!enabled) return undefined;
    const frame = positions.length > 300 ? 200 : positions.length > 80 ? 100 : 50;
    const timer = setInterval(() => {
      const now = Date.now();
      let active = false;
      anims.current.forEach((anim) => {
        if (now < anim.start + anim.duration) active = true;
      });
      if (active) tick();
    }, frame);
    return () => clearInterval(timer);
  }, [positions.length, enabled]);

  // recomputed on every frame (tick re-renders)
  const now = Date.now();
  if (!enabled) return positions;
  return positions.map((p) => {
    const anim = anims.current.get(p.deviceId);
    if (!anim || anim.key !== `${p.latitude}:${p.longitude}`) return p;
    const point = pointAt(anim, now);
    if (point.done && anim.duration <= 1) return p;
    return {
      ...p,
      latitude: point.latitude,
      longitude: point.longitude,
      course: anim.heading ?? p.course,
      glideKey: anim.key,
      glideEnd: anim.start + anim.duration,
    };
  });
};

export default useGlide;
