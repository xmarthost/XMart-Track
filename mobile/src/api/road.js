import { api, apiJson } from './server';
import Constants from 'expo-constants';
import { loadPrefs, savePrefs } from '../state/snapshot';

// The Google Play version has no location permission: no map report buttons and no driver mode there
// (owner's choice); the GitHub APK has them.
export const LOCATION_FEATURES = Constants.expoConfig?.extra?.store !== 'play';

// Road alerts (Safe City cameras, speed limits, police checks, road points): server API /api/xmart/road
// (docs/ROAD-ALERTS-CONTRACT.md) and the phone-only driver mode.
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
  // the road alerts the administrator switched off for everyone (customers do not see them)
  features: () => api(`${BASE}/features`),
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
const listeners = new Set();
export const onRoadChange = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const changed = () => listeners.forEach((l) => l());

// driver mode (this phone's GPS while the app is open), kept on this phone
export const loadDriverMode = async () => LOCATION_FEATURES && Boolean((await loadPrefs()).roadDriver);
export async function saveDriverMode(on) {
  await savePrefs({ roadDriver: Boolean(on) });
  changed();
}
