import { useEffect, useMemo, useState } from 'react';
import { logWarn } from '../state/log';

// The green journey line is drawn over the map picture, so where a car passes UNDER a flyover (for
// example the Lahore Ring Road over a boulevard) the line would run across the bridge. The bridges
// come from OpenStreetMap (Overpass API, free), and the line is cut where it crosses under one, so
// the part under the bridge is not shown. A car driving ON the bridge runs along it (same direction)
// and is not cut.
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const TILE = 0.02; // degrees (about 2 km): bridges are loaded and cached per tile
const MAX_TILES = 6; // never load more than this many tiles for one line
const MIN_ANGLE = 35; // degrees: crossing angle that counts as passing under (not along) a bridge
const HALF_WIDTH = { motorway: 22, trunk: 20, primary: 16, secondary: 13 }; // metres each side of the bridge centre
const DEFAULT_HALF_WIDTH = 11;

const tiles = new Map(); // "x:y" -> bridges [{ coords: [[lon, lat]...], half }] | null (failed) | undefined (loading)
let queue = Promise.resolve();

async function loadTile(key) {
  const [x, y] = key.split(':').map(Number);
  const s = y * TILE;
  const w = x * TILE;
  const box = `${s.toFixed(3)},${w.toFixed(3)},${(s + TILE).toFixed(3)},${(w + TILE).toFixed(3)}`;
  const query = `[out:json][timeout:20];way["bridge"]["bridge"!="no"]["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link)$"](${box});out geom;`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(OVERPASS, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    const json = await response.json();
    return (json.elements || [])
      .filter((e) => e.geometry?.length > 1)
      .map((e) => ({
        coords: e.geometry.map((g) => [g.lon, g.lat]),
        half: HALF_WIDTH[String(e.tags?.highway || '').replace('_link', '')] || DEFAULT_HALF_WIDTH,
      }));
  } finally {
    clearTimeout(timer);
  }
}

const tileKeys = (line) => {
  const keys = new Set();
  line.forEach(([lon, lat]) => keys.add(`${Math.floor(lon / TILE)}:${Math.floor(lat / TILE)}`));
  return [...keys];
};

// bridges near the line, loaded in the background; [] until they arrive (the line is then not cut)
export function useBridges(line) {
  const [version, setVersion] = useState(0);
  const keys = useMemo(() => tileKeys(line || []).slice(-MAX_TILES).join(','), [line]);
  useEffect(() => {
    let alive = true;
    keys
      .split(',')
      .filter((k) => k && !tiles.has(k))
      .forEach((key) => {
        tiles.set(key, undefined);
        queue = queue
          .then(() => loadTile(key))
          .then((list) => tiles.set(key, list))
          .catch((error) => {
            tiles.set(key, null);
            logWarn('bridges', `could not load bridges (${error.message || error}); the line is not cut`);
          })
          .finally(() => alive && setVersion((v) => v + 1));
      });
    return () => {
      alive = false;
    };
  }, [keys]);
  return useMemo(
    () => keys.split(',').flatMap((k) => tiles.get(k) || []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keys, version],
  );
}

// local flat coordinates in metres around a reference latitude
const project = (lat0) => {
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  return ([lon, lat]) => [lon * kx, lat * 110540];
};

// where segment p1-p2 crosses q1-q2: t along p (0..1) and the crossing angle in degrees, or null
function crossing(p1, p2, q1, q2) {
  const r = [p2[0] - p1[0], p2[1] - p1[1]];
  const s = [q2[0] - q1[0], q2[1] - q1[1]];
  const denom = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(denom) < 1e-9) return null;
  const qp = [q1[0] - p1[0], q1[1] - p1[1]];
  const t = (qp[0] * s[1] - qp[1] * s[0]) / denom;
  const u = (qp[0] * r[1] - qp[1] * r[0]) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  const angle = (Math.acos(Math.abs((r[0] * s[0] + r[1] * s[1]) / (Math.hypot(...r) * Math.hypot(...s)))) * 180) / Math.PI;
  return { t, angle };
}

// line [[lon, lat]...] -> list of pieces with the parts under bridges removed
export function cutUnderBridges(line, bridges) {
  if (!bridges?.length || !line || line.length < 2) return [line];
  const toXY = project(line[0][1]);
  const xy = line.map(toXY);
  const bridgeXY = bridges.map((b) => ({ pts: b.coords.map(toXY), half: b.half }));
  const pieces = [];
  let current = [line[0]];
  for (let i = 1; i < line.length; i += 1) {
    const a = xy[i - 1];
    const b = xy[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const gaps = [];
    if (length > 0.5) {
      bridgeXY.forEach(({ pts, half }) => {
        for (let k = 1; k < pts.length; k += 1) {
          const hit = crossing(a, b, pts[k - 1], pts[k]);
          if (hit && hit.angle >= MIN_ANGLE) {
            const reach = half / Math.sin((hit.angle * Math.PI) / 180) / length;
            gaps.push([Math.max(0, hit.t - reach), Math.min(1, hit.t + reach)]);
          }
        }
      });
    }
    if (!gaps.length) {
      current.push(line[i]);
      continue;
    }
    gaps.sort((g, h) => g[0] - h[0]);
    const at = (t) => [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t];
    let from = 0;
    gaps.forEach(([g0, g1]) => {
      if (g0 > from) current.push(at(g0));
      if (current.length > 1) pieces.push(current);
      current = [];
      from = Math.max(from, g1);
      current.push(at(from));
    });
    current.push(line[i]);
  }
  if (current.length > 1) pieces.push(current);
  return pieces;
}
