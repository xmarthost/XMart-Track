import { api, apiJson } from './server';

// Road alerts (Safe City cameras, speed limits, police checks, road points): server API /api/xmart/road
// (docs/ROAD-ALERTS-CONTRACT.md). The app never uses the phone's own GPS (owner's choice): cameras are added from
// the web page or the bundled data.
const BASE = 'api/xmart/road';

export const roadApi = {
  stats: () => api(`${BASE}/stats`),
  reports: () => api(`${BASE}/reports`),
  approve: (id) => apiJson(`${BASE}/reports/${encodeURIComponent(id)}/approve`, 'POST'),
  reject: (id) => apiJson(`${BASE}/reports/${encodeURIComponent(id)}/reject`, 'POST'),
  broadcasts: () => api(`${BASE}/broadcasts`),
  broadcast: (point) => apiJson(`${BASE}/broadcasts`, 'POST', point),
  endBroadcast: (id) => apiJson(`${BASE}/broadcasts/${encodeURIComponent(id)}`, 'DELETE'),
  settings: () => api(`${BASE}/settings`),
  saveSettings: (settings) => apiJson(`${BASE}/settings`, 'PUT', settings),
  test: (deviceId, type) => apiJson(`${BASE}/test`, 'POST', { deviceId, type }),
  // the road alerts the administrator switched off for everyone (customers do not see them)
  features: () => api(`${BASE}/features`),
};

// Feature keys (org.traccar.road.RoadFeature). Removed 2026-12-30 (too many alerts): fog, toll plaza, usual trip,
// school / hospital, speed breaker, railway, dangerous turn, long drive, harsh driving, maintenance, documents and
// daily summary. optIn: off until the account switches it on (user attribute xm.road.on). Every road alert follows the phone's vehicle choice
// (Voice alerts -> My vehicles), like the other voice alerts.
export const ROAD_GROUPS = [
  {
    key: 'cameras',
    title: 'Cameras & speed',
    items: [
      { key: 'camera', label: 'Safe City camera ahead' },
      { key: 'cameraSpeed', label: 'Over speed near a camera' },
      { key: 'roadLimit', label: 'Road speed limit / over the limit' },
    ],
  },
  {
    key: 'motorway',
    title: 'Motorway',
    items: [
      { key: 'motorway', label: 'Motorway over speed' },
      { key: 'police', label: 'Police speed check reported ahead' },
    ],
  },
  {
    key: 'traffic',
    title: 'Traffic & route',
    items: [
      { key: 'rush', label: 'Rush ahead and the delay' },
      { key: 'route', label: 'Other route before a jam' },
      { key: 'closure', label: 'Road closed / admin message' },
    ],
  },
  {
    key: 'points',
    title: 'Road points',
    items: [
      { key: 'newCity', label: 'Welcome to a new city' },
    ],
  },
  {
    key: 'driving',
    title: 'Driving',
    items: [
      { key: 'seatBelt', label: 'Seat belt at the trip start' },
    ],
  },
  {
    key: 'owner',
    title: 'Owner reports',
    owner: true,
    items: [
      { key: 'night', label: 'Vehicle moving at night', optIn: true },
    ],
  },
];
export const ROAD_KEYS = ROAD_GROUPS.flatMap((g) => g.items.map((i) => i.key));
