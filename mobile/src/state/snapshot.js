import * as FileSystem from 'expo-file-system/legacy';

// The last vehicle list and positions, kept in the app's private storage. When the app is opened
// again it shows them at once (no empty screen while the server answers); live data replaces them
// within a second or two.
const FILE = `${FileSystem.documentDirectory || ''}snapshot.json`;
const MAX_AGE_MS = 3 * 24 * 3600 * 1000;
// a dealer's / admin's customer list and their vehicles (the account switch list), kept the same way
const ACCOUNTS_FILE = `${FileSystem.documentDirectory || ''}accounts.json`;

export async function loadSnapshot() {
  try {
    if (!FileSystem.documentDirectory) return null;
    const info = await FileSystem.getInfoAsync(FILE);
    if (!info.exists) return null;
    const data = JSON.parse(await FileSystem.readAsStringAsync(FILE));
    if (!data?.user?.id || Date.now() - (data.savedAt || 0) > MAX_AGE_MS) return null;
    return data;
  } catch {
    return null;
  }
}

export async function saveSnapshot(user, devices, positions) {
  try {
    if (!FileSystem.documentDirectory || !user?.id) return;
    await FileSystem.writeAsStringAsync(FILE, JSON.stringify({ savedAt: Date.now(), user, devices, positions }));
  } catch {
    // only a speed-up: never matters if it fails
  }
}

export async function clearSnapshot() {
  try {
    await FileSystem.deleteAsync(FILE, { idempotent: true });
    await FileSystem.deleteAsync(ACCOUNTS_FILE, { idempotent: true });
    await FileSystem.deleteAsync(BUSINESS_FILE, { idempotent: true });
  } catch {
    // nothing saved
  }
}

export async function loadAccountsCache(userId) {
  try {
    if (!FileSystem.documentDirectory) return null;
    const info = await FileSystem.getInfoAsync(ACCOUNTS_FILE);
    if (!info.exists) return null;
    const data = JSON.parse(await FileSystem.readAsStringAsync(ACCOUNTS_FILE));
    if (data?.userId !== userId || Date.now() - (data.savedAt || 0) > MAX_AGE_MS) return null;
    return data;
  } catch {
    return null;
  }
}

export async function saveAccountsCache(userId, accounts, fleet) {
  try {
    if (!FileSystem.documentDirectory || !userId) return;
    await FileSystem.writeAsStringAsync(ACCOUNTS_FILE, JSON.stringify({ savedAt: Date.now(), userId, accounts, fleet }));
  } catch {
    // only a speed-up
  }
}

// the Business tab's summary (counters, customers, vehicles), shown at once next time
const BUSINESS_FILE = `${FileSystem.documentDirectory || ''}business.json`;

export async function loadBusinessCache(userId) {
  try {
    if (!FileSystem.documentDirectory) return null;
    const info = await FileSystem.getInfoAsync(BUSINESS_FILE);
    if (!info.exists) return null;
    const data = JSON.parse(await FileSystem.readAsStringAsync(BUSINESS_FILE));
    if (data?.userId !== userId || Date.now() - (data.savedAt || 0) > MAX_AGE_MS) return null;
    return data.summary;
  } catch {
    return null;
  }
}

export async function saveBusinessCache(userId, summary) {
  try {
    if (!FileSystem.documentDirectory || !userId) return;
    await FileSystem.writeAsStringAsync(BUSINESS_FILE, JSON.stringify({ savedAt: Date.now(), userId, summary }));
  } catch {
    // only a speed-up
  }
}

// small app preferences (e.g. which tab opens first), kept next to the snapshot
const PREFS_FILE = `${FileSystem.documentDirectory || ''}prefs.json`;

export async function loadPrefs() {
  try {
    if (!FileSystem.documentDirectory) return {};
    const info = await FileSystem.getInfoAsync(PREFS_FILE);
    if (!info.exists) return {};
    return JSON.parse(await FileSystem.readAsStringAsync(PREFS_FILE)) || {};
  } catch {
    return {};
  }
}

export async function savePrefs(changes) {
  try {
    if (!FileSystem.documentDirectory) return;
    const next = { ...(await loadPrefs()), ...changes };
    await FileSystem.writeAsStringAsync(PREFS_FILE, JSON.stringify(next));
  } catch {
    // a preference only
  }
}

// Voice alerts: the vehicles this phone speaks for, per account ({ "<userId>": [deviceIds] }; no entry = all).
// Kept on this phone only, so family members sharing one login each choose their own vehicles. Not removed on
// log-out or app updates. The Android voice service reads the same file (files/voice-cars.json).
const VOICE_CARS_FILE = `${FileSystem.documentDirectory || ''}voice-cars.json`;

async function readVoiceCars() {
  try {
    if (!FileSystem.documentDirectory) return {};
    const info = await FileSystem.getInfoAsync(VOICE_CARS_FILE);
    if (!info.exists) return {};
    return JSON.parse(await FileSystem.readAsStringAsync(VOICE_CARS_FILE)) || {};
  } catch {
    return {};
  }
}

// null = all vehicles
export async function loadVoiceCars(userId) {
  const all = await readVoiceCars();
  const ids = all[String(userId)];
  return Array.isArray(ids) ? ids.map(Number) : null;
}

export async function saveVoiceCars(userId, ids) {
  if (!FileSystem.documentDirectory || !userId) return;
  const all = await readVoiceCars();
  if (ids === null) delete all[String(userId)];
  else all[String(userId)] = ids.map(Number);
  await FileSystem.writeAsStringAsync(VOICE_CARS_FILE, JSON.stringify(all));
}

// Push notifications (ACC on/off, alarms...): the vehicles this phone gets them for, per account
// ({ "<userId>": [deviceIds] }; no entry = all). The server keeps a copy for this phone's token and sends only those.
const ALERT_CARS_FILE = `${FileSystem.documentDirectory || ''}alert-cars.json`;

async function readAlertCars() {
  try {
    if (!FileSystem.documentDirectory) return {};
    const info = await FileSystem.getInfoAsync(ALERT_CARS_FILE);
    if (!info.exists) return {};
    return JSON.parse(await FileSystem.readAsStringAsync(ALERT_CARS_FILE)) || {};
  } catch {
    return {};
  }
}

// null = all vehicles
export async function loadAlertCars(userId) {
  const all = await readAlertCars();
  const ids = all[String(userId)];
  return Array.isArray(ids) ? ids.map(Number) : null;
}

export async function saveAlertCars(userId, ids) {
  if (!FileSystem.documentDirectory || !userId) return;
  const all = await readAlertCars();
  if (ids === null) delete all[String(userId)];
  else all[String(userId)] = ids.map(Number);
  await FileSystem.writeAsStringAsync(ALERT_CARS_FILE, JSON.stringify(all));
}
