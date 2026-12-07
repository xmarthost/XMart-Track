import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { distanceM } from './roadMatch';

// Smooth car movement like ride-hailing and delivery apps. The tracker sends a fix every few
// seconds; the car is shown one fix behind and glides to the new fix at an even speed, taking about
// as long as the fixes take to arrive, so it reaches a point just as the next one comes in instead of
// rushing there and waiting. It follows the road line (bends, U-turns, roundabouts) when the road-
// matched route is known, and the car points along the way it is going, not by the raw tracker
// course, so it does not look like it is drifting sideways through a turn.
const MIN_MS = 1000;
const MAX_MS = 30000;
const FIRST_MS = 1500;
const JUMP_M = 500; // at least this far, and farther than the car can drive in the time: no animation
const MAX_MPS = 45; // 160 km/h
const STALE_MS = 120000; // no fix seen for this long (no network): no animation
const FRAME_MS = 50; // about 20 frames per second
const LOOK_AHEAD_M = 8; // heading = direction to the point a few metres ahead on the path
const TURN_MS = 600; // how long the car takes to turn to a new heading when it starts moving

const timing = new Map(); // id -> { key, at, gap, duration, jump, lon, lat }

// while the screen is off the app gets no fixes; the first fix after it comes back is put straight on
// the map (the car must not drive across houses from where it was to where it is now)
let resumedAt = 0;
AppState.addEventListener('change', (state) => {
  if (state === 'active') resumedAt = Date.now();
});

// How long the move to this fix should take; the same answer for the map and the camera.
// It follows the usual time between fixes (smoothed), so one late or early fix does not make the car
// race or crawl.
export const moveDuration = (id, latitude, longitude) => moveInfo(id, latitude, longitude).duration;

// { duration, jump }: jump = put the car (and the camera) straight on the new fix, without a glide
export function moveInfo(id, latitude, longitude) {
  const key = `${latitude}:${longitude}`;
  const known = timing.get(id);
  if (known?.key === key) return known;
  const now = Date.now();
  if (!known) {
    const first = { key, at: now, gap: null, duration: FIRST_MS, jump: true, lon: longitude, lat: latitude };
    timing.set(id, first);
    return first;
  }
  const moved = distanceM([known.lon, known.lat], [longitude, latitude]);
  const jump =
    now - known.at > STALE_MS || known.at < resumedAt || moved > Math.max(JUMP_M, (MAX_MPS * (now - known.at)) / 1000);
  const raw = Math.min(MAX_MS, Math.max(MIN_MS, now - known.at));
  const gap = known.gap ? known.gap * 0.6 + raw * 0.4 : raw;
  // a little longer than the usual gap, so the car is still rolling when the next fix arrives
  const duration = Math.min(MAX_MS, Math.max(MIN_MS, Math.max(raw, gap) * 1.05));
  const info = { key, at: now, gap: jump ? known.gap : gap, duration, jump, lon: longitude, lat: latitude };
  timing.set(id, info);
  return info;
}

const turn = (from, to) => ((((to - from) % 360) + 540) % 360) - 180; // shortest way round

const bearing = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b[0] - a[0])) * Math.cos(toRad(b[1]));
  const x = Math.cos(toRad(a[1])) * Math.sin(toRad(b[1])) - Math.sin(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.cos(toRad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

// nearest point of a line to p: { i (segment), d (metres) }
function nearest(line, p, from = 0, to = line.length - 1) {
  let best = { i: from, d: Infinity };
  const kx = Math.cos((p[1] * Math.PI) / 180);
  for (let i = Math.max(0, from); i < Math.min(to, line.length - 1); i += 1) {
    const ax = line[i][0] * kx;
    const ay = line[i][1];
    const dx = line[i + 1][0] * kx - ax;
    const dy = line[i + 1][1] - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((p[0] * kx - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy))) : 0;
    const q = [(ax + t * dx) / kx, ay + t * dy];
    const d = distanceM(q, p);
    if (d < best.d) best = { i, d };
  }
  return best;
}

// the way from -> to along the road line, or a straight line when the road is not known there
function roadPath(line, from, to) {
  const straight = [from, to];
  if (!line || line.length < 2) return straight;
  // only a road line right under the car counts: streets in a housing block are 30-40 m apart, so a
  // wider reach made the car follow the next street (it seemed to cross the houses in between)
  const end = nearest(line, to, Math.max(0, line.length - 120));
  if (end.d > 20) return straight;
  const start = nearest(line, from, Math.max(0, end.i - 120), end.i + 1);
  if (start.d > 20 || start.i > end.i) return straight;
  const path = [from, ...line.slice(start.i + 1, end.i + 1), to];
  const length = pathLength(path);
  // a road detour much longer than the straight move is a matching mistake (round the block the
  // other way); a U-turn or a bend is at most about twice the straight move between two fixes
  return length <= distanceM(from, to) * 2.2 + 25 ? path : straight;
}

const pathLength = (path) => path.reduce((sum, c, i) => (i ? sum + distanceM(path[i - 1], c) : 0), 0);

// point at distance s along the path
function along(a, s) {
  let left = Math.max(0, Math.min(s, a.length));
  for (let i = 1; i < a.path.length; i += 1) {
    const seg = a.segs[i - 1];
    if (left <= seg || i === a.path.length - 1) {
      const t = seg > 0 ? Math.min(1, left / seg) : 1;
      const p = a.path[i - 1];
      const q = a.path[i];
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    }
    left -= seg;
  }
  return a.path[a.path.length - 1];
}

function makeAnim(path, fromCourse, endCourse, start, duration) {
  const segs = path.slice(1).map((c, i) => distanceM(path[i], c));
  const length = segs.reduce((x, y) => x + y, 0);
  return { path, segs, length, fromCourse, endCourse, start, duration, to: path[path.length - 1] };
}

function position(a, now) {
  const t = Math.min(1, Math.max(0, (now - a.start) / a.duration));
  if (a.length < 3) {
    // standing (or a few metres of GPS noise): keep the car still, turn to the tracker course slowly
    const k = Math.min(1, (now - a.start) / TURN_MS);
    return { coords: a.to, course: (a.fromCourse + turn(a.fromCourse, a.endCourse) * k + 360) % 360 };
  }
  const s = a.length * t;
  const coords = along(a, s);
  // direction of travel: towards a point a few metres ahead (smooths the corners of the road line)
  const from = s + LOOK_AHEAD_M > a.length ? along(a, Math.max(0, a.length - LOOK_AHEAD_M)) : coords;
  const heading = bearing(from, along(a, Math.min(a.length, s + LOOK_AHEAD_M)));
  const k = Math.min(1, (now - a.start) / TURN_MS);
  return { coords, course: (a.fromCourse + turn(a.fromCourse, heading) * k + 360) % 360 };
}

// cars: [{ id, latitude, longitude, course, state }] -> same list with animated positions
// paths: { [carId]: road line [[lon, lat], ...] } used to follow the road between fixes
export function useSmoothCars(cars, enabled = true, paths = null) {
  const [frame, setFrame] = useState(0);
  const anim = useRef({}); // id -> animation
  const pathsRef = useRef(paths);
  pathsRef.current = paths;

  useEffect(() => {
    if (!enabled) return;
    const now = Date.now();
    cars.forEach((car) => {
      const target = [car.longitude, car.latitude];
      const a = anim.current[car.id];
      if (a && a.to[0] === target[0] && a.to[1] === target[1]) return;
      const key = `${car.latitude}:${car.longitude}`;
      if (a && a.ignored === key) return;
      const { duration, jump } = moveInfo(car.id, car.latitude, car.longitude);
      const current = a ? position(a, now) : null;
      // a driving car never goes backwards: a fix a few metres behind it (GPS wobble) is not driven to
      if (current && !jump && a.length >= 3 && (car.speed ?? 1) > 1.5) {
        const back = distanceM(current.coords, target);
        if (back < 40 && Math.abs(turn(current.course, bearing(current.coords, target))) > 120) {
          a.ignored = key;
          return;
        }
      }
      if (!current || jump) {
        anim.current[car.id] = makeAnim([target, target], car.course || 0, car.course || 0, now, 1);
        return;
      }
      const path = roadPath(pathsRef.current?.[car.id], current.coords, target);
      anim.current[car.id] = makeAnim(path, current.course, car.course ?? current.course, now, duration);
      // the car keeps its heading when it is standing still
      if (anim.current[car.id].length < 3 && distanceM(current.coords, target) < 3) anim.current[car.id].endCourse = current.course;
    });
    const ids = new Set(cars.map((c) => c.id));
    Object.keys(anim.current).forEach((id) => !ids.has(Number(id)) && delete anim.current[id]);
  }, [cars, enabled]);

  // the road-matched line usually comes a second or two after the fix: put the rest of a straight
  // move onto the road then, so bends and roundabouts are driven along the road
  const lineKey = paths ? Object.entries(paths).map(([id, l]) => `${id}:${l?.length || 0}:${l?.[l.length - 1]?.join(',')}`).join('|') : '';
  useEffect(() => {
    if (!enabled || !paths) return;
    const now = Date.now();
    Object.entries(paths).forEach(([id, line]) => {
      const a = anim.current[id];
      if (!a || a.path.length !== 2 || a.length < 3 || now - a.start >= a.duration) return;
      const current = position(a, now);
      const path = roadPath(line, current.coords, a.to);
      if (path.length <= 2) return;
      anim.current[id] = makeAnim(path, current.course, a.endCourse, now, a.duration - (now - a.start));
      anim.current[id].fromCourse = current.course;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      if (Object.values(anim.current).some((a) => now - a.start < Math.max(a.duration, TURN_MS) + FRAME_MS)) setFrame((f) => f + 1);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [enabled]);

  if (!enabled) return cars;
  const now = Date.now();
  return cars.map((car) => {
    const a = anim.current[car.id];
    if (!a) return car;
    const p = position(a, now);
    return { ...car, longitude: p.coords[0], latitude: p.coords[1], course: p.course, frame };
  });
}
