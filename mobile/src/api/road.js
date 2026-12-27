import * as FileSystem from 'expo-file-system/legacy';
import { api, apiJson } from './server';
import Constants from 'expo-constants';
import { loadPrefs, savePrefs } from '../state/snapshot';

// The Google Play version has no location permission: no map report buttons and no driver mode there
// (owner's choice); the GitHub APK has them.
export const LOCATION_FEATURES = Constants.expoConfig?.extra?.store !== 'play';

// Road alerts (Safe City cameras, speed limits, police checks, road points): server API /api/xmart/road
// (docs/ROAD-ALERTS-CONTRACT.md) and the phone-only choices (which cars this phone drives, driver mode).
const BASE = 'api/xmart/road';

export const roadApi = {
  stats: () => api(`${BASE}/stats`),
  reports: () => api(`${BASE}/reports`),
  approve: (id) => apiJson(`${BASE}/reports/${encodeURIComponent(id)}/approve`, 'POST'),
  reject: (id) => apiJson(`${BASE}/reports/${encodeURIComponent(id)}/reject`, 'POST'),
  report: (body) => apiJson(`${BASE}/reports`, 'POST', body),
  addPoint: (point) => apiJson(`${BASE}/points`, 'POST', point),
  broadcasts: () => api(`${BASE}/broadcasts`),
  broadcast: (point) => apiJson(`${BASE}/broadcasts`, 'POST', point),
  endBroadcast: (id) => apiJson(`${BASE}/broadcasts/${encodeURIComponent(id)}`, 'DELETE'),
  settings: () => api(`${BASE}/settings`),
  saveSettings: (settings) => apiJson(`${BASE}/settings`, 'PUT', settings),
  test: (deviceId, type) => apiJson(`${BASE}/test`, 'POST', { deviceId, type }),
  position: (body) => apiJson(`${BASE}/position`, 'POST', body),
  // photo of a camera the admin added: the JPEG bytes as the request body
  async photo(id, uri) {
    const file = await fetch(uri);
    const blob = await file.blob();
    return api(`${BASE}/points/${encodeURIComponent(id)}/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: blob,
      timeout: 60000,
    });
  },
};

// Feature keys (org.traccar.road.RoadFeature). Driver features are spoken only on phones that chose the car as
// "I drive this car"; owner features follow the normal voice vehicle choice.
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
      { key: 'fog', label: 'Fog / weather on the motorway' },
      { key: 'toll', label: 'Toll plaza ahead' },
    ],
  },
  {
    key: 'traffic',
    title: 'Traffic & route',
    items: [
      { key: 'rush', label: 'Rush ahead and the delay' },
      { key: 'route', label: 'Other route before a jam' },
      { key: 'usualTrip', label: 'Usual trip check at the start' },
      { key: 'closure', label: 'Road closed / admin message' },
    ],
  },
  {
    key: 'points',
    title: 'Road points',
    items: [
      { key: 'school', label: 'School / hospital zone' },
      { key: 'breaker', label: 'Speed breaker' },
      { key: 'railway', label: 'Railway crossing' },
      { key: 'danger', label: 'Dangerous turn / accident spot' },
      { key: 'newCity', label: 'Welcome to a new city' },
    ],
  },
  {
    key: 'driving',
    title: 'Driving',
    items: [
      { key: 'seatBelt', label: 'Seat belt at the trip start' },
      { key: 'longDrive', label: 'Long drive, take a break' },
      { key: 'harsh', label: 'Harsh braking / sudden speed-up' },
    ],
  },
  {
    key: 'owner',
    title: 'Owner reports',
    owner: true,
    items: [
      { key: 'night', label: 'Vehicle moving at night' },
      { key: 'maintenance', label: 'Maintenance due' },
      { key: 'documents', label: 'Token tax / fitness / insurance date' },
      { key: 'dailySummary', label: 'Daily summary' },
    ],
  },
];
export const ROAD_KEYS = ROAD_GROUPS.flatMap((g) => g.items.map((i) => i.key));

// "I drive this car": the vehicles THIS phone drives, per account ({ "<userId>": [deviceIds] }), in the app's files
// folder next to voice-cars.json. The Android voice service reads it for road alerts (xmKind = road).
const ROAD_CARS_FILE = `${FileSystem.documentDirectory || ''}road-cars.json`;

async function readRoadCars() {
  try {
    if (!FileSystem.documentDirectory) return {};
    const info = await FileSystem.getInfoAsync(ROAD_CARS_FILE);
    if (!info.exists) return {};
    return JSON.parse(await FileSystem.readAsStringAsync(ROAD_CARS_FILE)) || {};
  } catch {
    return {};
  }
}

const listeners = new Set();
export const onRoadChange = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const changed = () => listeners.forEach((l) => l());

// null = no entry yet
export async function loadRoadCars(userId) {
  const all = await readRoadCars();
  const ids = all[String(userId)];
  return Array.isArray(ids) ? ids.map(Number) : null;
}

export async function saveRoadCars(userId, ids) {
  if (!FileSystem.documentDirectory || !userId) return;
  const all = await readRoadCars();
  all[String(userId)] = (ids || []).map(Number);
  await FileSystem.writeAsStringAsync(ROAD_CARS_FILE, JSON.stringify(all));
  changed();
}

// first time for this account on this phone: all vehicles when it has 1 or 2, else none (the user picks)
export async function ensureRoadCars(userId, deviceIds) {
  if (!userId || !deviceIds?.length) return null;
  const saved = await loadRoadCars(userId);
  if (saved !== null) return saved;
  const ids = deviceIds.length <= 2 ? deviceIds.map(Number) : [];
  await saveRoadCars(userId, ids);
  return ids;
}

// driver mode (this phone's GPS while the app is open), kept on this phone
export const loadDriverMode = async () => LOCATION_FEATURES && Boolean((await loadPrefs()).roadDriver);
export async function saveDriverMode(on) {
  await savePrefs({ roadDriver: Boolean(on) });
  changed();
}
