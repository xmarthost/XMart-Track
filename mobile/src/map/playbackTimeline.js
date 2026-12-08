import { distanceM } from './roadMatch';

// Playback timeline: the car is played by the clock of the drive (like WanWay), not one GPS point per
// step. Between two fixes it moves smoothly along the road line, so it neither jumps nor cuts corners.

const MAX_GAP_S = 60; // a longer gap between two moving fixes is a parking or a signal loss ...
const GAP_PLAY_S = 2; // ... and plays in this many seconds of drive time
const NEAR_M = 25; // a fix this close to the road line is on it
const LOOK_M = 8; // heading: towards a point this far ahead on the path

const time = (t) => new Date(t).getTime();

const bearing = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const y = Math.sin(toRad(b[0] - a[0])) * Math.cos(toRad(b[1]));
  const x = Math.cos(toRad(a[1])) * Math.sin(toRad(b[1])) - Math.sin(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.cos(toRad(b[0] - a[0]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

// nearest segment of the line to p between line points from..to: { i, d (metres, approximate) }
function nearest(line, p, from, to) {
  const kx = 111320 * Math.cos((p[1] * Math.PI) / 180);
  const ky = 110540;
  let best = { i: from, d: Infinity };
  for (let i = from; i < Math.min(to, line.length - 1); i += 1) {
    const ax = (line[i][0] - p[0]) * kx;
    const ay = (line[i][1] - p[1]) * ky;
    const dx = (line[i + 1][0] - line[i][0]) * kx;
    const dy = (line[i + 1][1] - line[i][1]) * ky;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.d) best = { i, d };
  }
  return best;
}

const pathOf = (path) => {
  const segs = path.slice(1).map((c, i) => distanceM(path[i], c));
  return { path, segs, length: segs.reduce((x, y) => x + y, 0) };
};

function along(seg, s) {
  let left = Math.max(0, Math.min(s, seg.length));
  for (let i = 1; i < seg.path.length; i += 1) {
    const d = seg.segs[i - 1];
    if (left <= d || i === seg.path.length - 1) {
      const t = d > 0 ? Math.min(1, left / d) : 1;
      const p = seg.path[i - 1];
      const q = seg.path[i];
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    }
    left -= d;
  }
  return seg.path[seg.path.length - 1];
}

// frames: moving fixes in time order; line: the road line [[lon, lat], ...] of those fixes (or null)
export function buildTimeline(frames, line) {
  if (!frames || frames.length < 2) return null;
  const pts = frames.map((p) => [p.longitude, p.latitude]);
  const onLine = [];
  if (line && line.length > 1) {
    let from = 0;
    let misses = 0;
    pts.forEach((p, i) => {
      const hit = nearest(line, p, from, from + 400 + misses * 200);
      if (hit.d <= NEAR_M) {
        onLine[i] = hit;
        from = hit.i;
        misses = 0;
      } else {
        onLine[i] = null;
        misses += 1;
      }
    });
  }
  const segs = [];
  const t = [0];
  const dist = [0];
  let lastCourse = frames[0].course || 0;
  const courses = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const straight = distanceM(pts[i], pts[i + 1]);
    let seg = pathOf([pts[i], pts[i + 1]]);
    const a = onLine[i];
    const b = onLine[i + 1];
    if (a && b && a.i <= b.i) {
      const road = pathOf([pts[i], ...line.slice(a.i + 1, b.i + 1), pts[i + 1]]);
      // a road way much longer than the straight move is a matching mistake (round the block)
      if (road.length <= straight * 2.2 + 25) seg = road;
    }
    const dt = (time(frames[i + 1].fixTime) - time(frames[i].fixTime)) / 1000;
    const gap = dt > MAX_GAP_S;
    segs.push({ ...seg, gap: gap && straight > 200 });
    t.push(t[i] + (dt <= 0 ? 0.5 : gap ? GAP_PLAY_S : dt));
    dist.push(dist[i] + seg.length);
    if (seg.length >= 3) lastCourse = bearing(seg.path[0], along(seg, Math.min(seg.length, LOOK_M)));
    courses.push(lastCourse);
  }
  return { frames, segs, t, dist, courses, total: t[t.length - 1] };
}

// the car at drive time vt (seconds): { latitude, longitude, course, speed, fixTime, travelled }
export function positionAt(tl, vt) {
  if (!tl) return null;
  const { frames, segs, t } = tl;
  const v = Math.max(0, Math.min(vt, tl.total));
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (t[mid] <= v) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const seg = segs[i];
  const span = t[i + 1] - t[i];
  const f = span > 0 ? Math.min(1, (v - t[i]) / span) : 1;
  // a far move over a signal gap is not driven: the car appears at the next fix
  const s = seg.gap ? (f < 1 ? 0 : seg.length) : seg.length * f;
  const coords = along(seg, s);
  let course = tl.courses[i];
  if (seg.length >= 3 && !seg.gap) {
    const back = s + LOOK_M > seg.length ? along(seg, Math.max(0, seg.length - LOOK_M)) : coords;
    course = bearing(back, along(seg, Math.min(seg.length, s + LOOK_M)));
  }
  const a = frames[i];
  const b = frames[i + 1];
  return {
    latitude: coords[1],
    longitude: coords[0],
    course,
    speed: (a.speed || 0) + ((b.speed || 0) - (a.speed || 0)) * f,
    fixTime: time(a.fixTime) + (time(b.fixTime) - time(a.fixTime)) * f,
    travelled: tl.dist[i] + s,
  };
}

// drive time of the fix nearest to a moment (ms)
export function timeAt(tl, ms) {
  if (!tl) return 0;
  const i = tl.frames.findIndex((p) => time(p.fixTime) >= ms);
  return i < 0 ? tl.total : tl.t[i];
}
