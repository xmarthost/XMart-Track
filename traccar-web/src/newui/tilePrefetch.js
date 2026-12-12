import { map } from '../map/core/MapView';

// Loads the map pictures (tiles) along a playback route before the vehicle gets there, so the map
// is already drawn while it plays. The browser keeps them, and the map then takes them from there.

const quadkey = (x, y, z) => {
  let key = '';
  for (let i = z; i > 0; i -= 1) {
    let digit = 0;
    const mask = 1 << (i - 1);
    if (x & mask) digit += 1;
    if (y & mask) digit += 2;
    key += digit;
  }
  return key;
};

const tileOf = (lon, lat, z) => {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const r = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  return [Math.min(Math.max(x, 0), n - 1), Math.min(Math.max(y, 0), n - 1)];
};

const rasterTemplates = () => {
  const sources = map.getStyle()?.sources || {};
  return Object.values(sources)
    .filter((s) => s.type === 'raster' && Array.isArray(s.tiles) && s.tiles.length)
    .map((s) => ({ templates: s.tiles, offset: (s.tileSize || 256) >= 512 ? 1 : 0 }));
};

const done = new Set();
let queue = [];
let running = 0;

const pump = () => {
  while (running < 6 && queue.length) {
    const url = queue.shift();
    running += 1;
    fetch(url)
      .then((r) => r.blob())
      .catch(() => {})
      .finally(() => {
        running -= 1;
        pump();
      });
  }
};

// points: [[lon, lat], ...] in route order; the start of the route is loaded first
export const prefetchRouteTiles = (points, zooms = [15, 16], limit = 600) => {
  if (!map || !points?.length) return;
  const sources = rasterTemplates();
  if (!sources.length) return;
  const urls = [];
  const step = Math.max(1, Math.floor(points.length / 2000));
  sources.forEach(({ templates, offset }) => {
    zooms.forEach((zoom) => {
      const z = Math.max(0, zoom - offset);
      const seen = new Set();
      for (let i = 0; i < points.length; i += step) {
        const [cx, cy] = tileOf(points[i][0], points[i][1], z);
        for (let dx = -1; dx <= 1; dx += 1) {
          for (let dy = -1; dy <= 1; dy += 1) {
            const x = cx + dx;
            const y = cy + dy;
            const id = `${x}/${y}`;
            if (!seen.has(id)) {
              seen.add(id);
              const template = templates[(x + y) % templates.length];
              const url = template
                .replace('{z}', z)
                .replace('{x}', x)
                .replace('{y}', y)
                .replace('{quadkey}', quadkey(x, y, z));
              if (!done.has(url)) urls.push(url);
            }
          }
        }
      }
    });
  });
  const picked = urls.slice(0, limit);
  picked.forEach((url) => done.add(url));
  if (done.size > 20000) done.clear();
  // a new route goes before what is left of the old one
  queue = picked.concat(queue).slice(0, 1500);
  pump();
};

export default prefetchRouteTiles;
