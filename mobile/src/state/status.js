import { palette } from './theme';

// theme colours (Arctic / Ocean / Graphite / Midnight, see theme.js) + fixed status colours
export const colors = {
  teal: palette.teal,
  tealDark: palette.tealDark,
  background: palette.background,
  card: palette.card,
  text: palette.text,
  muted: palette.muted,
  border: palette.border,
  subtle: palette.subtle,
  header: palette.header,
  headerText: palette.headerText,
  dark: palette.dark,
  // the same status colours for every account, theme and layout (moving / idle / static / offline)
  moving: '#16A34A',
  idle: '#F59E0B',
  static: '#2563EB',
  offline: '#DC2626',
  inactive: '#94A3B8',
  amber: '#F59E0B',
};

export const carImages = {
  moving: require('../../assets/cars/car-moving.png'),
  idle: require('../../assets/vehicles/sedan-orange.png'),
  static: require('../../assets/cars/car-static.png'),
  offline: require('../../assets/cars/car-offline.png'),
  inactive: require('../../assets/cars/car-inactive.png'),
};

// a vehicle whose subscription (expiry set by the dealer) has ended: red, it stops updating
export const isExpired = (device) => Boolean(device?.expirationTime) && new Date(device.expirationTime).getTime() < Date.now();

// minutes a vehicle may stay silent before it counts as offline (parked trackers report less often)
const SILENT_MINUTES = 35;

export const getState = (device, position) => {
  if (isExpired(device)) return 'offline';
  if (!device) return 'inactive';
  // "inactive" only for a tracker that never sent anything; one that stopped reporting is offline
  if (!device.lastUpdate && !position) return 'inactive';
  if (device.status === 'offline') return 'offline';
  if (device.status !== 'online') {
    const age = device.lastUpdate ? Date.now() - new Date(device.lastUpdate).getTime() : Infinity;
    if (age > SILENT_MINUTES * 60 * 1000) return 'offline';
  }
  // "moving" only from a recent GPS fix: an old fix (tracker not reporting) is not shown as driving
  const age = position?.fixTime ? Date.now() - new Date(position.fixTime).getTime() : Infinity;
  const fresh = age < 3 * 60 * 1000;
  const motion = position?.attributes?.motion;
  if (fresh && (motion === true || (motion === undefined && position?.speed > 1.5))) return 'moving';
  // a short stop in traffic or at a signal (engine on) is still driving: the server keeps such a
  // vehicle "moving" for 3 minutes (xmState); a tracker reporting every few minutes is checked by time
  const a = position?.attributes || {};
  if (a.xmState === 'moving' && a.ignition !== false && age < 4 * 60 * 1000) {
    const stoppedAt = a.xmPause ? new Date(a.xmPause).getTime() : null;
    if (!stoppedAt || Date.now() - stoppedAt < 3 * 60 * 1000) return 'moving';
  }
  return position?.attributes?.ignition ? 'idle' : 'static';
};

// "25m27s", "16h17m", "2d23h" (like the lists of WanWay / Tracksolid)
export const shortDuration = (ms) => {
  if (ms == null || Number.isNaN(ms) || ms < 0) return '';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d${h}h`;
  if (h > 0) return `${h}h${m}m`;
  return `${m}m${s % 60}s`;
};

const pad2 = (n) => String(n).padStart(2, '0');
// today: 09:11:12, other days: 2026-11-29
// All times in the app are Pakistan time (UTC+5, no daylight saving), the same as in the SMS and
// WhatsApp alerts, whatever time zone the phone is set to. pkDate() returns a Date whose local
// getters (getHours, getDate, ...) read Pakistan time; use it only for showing times.
export const PK_OFFSET_MINUTES = 300;
export const pkDate = (time) => {
  const d = new Date(time);
  return new Date(d.getTime() + (PK_OFFSET_MINUTES + d.getTimezoneOffset()) * 60000);
};

export const clockOrDate = (time) => {
  if (!time) return '';
  const d = pkDate(time);
  const now = pkDate(Date.now());
  if (d.toDateString() === now.toDateString()) return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

/**
 * What the list shows for a vehicle: badge under the icon (speed or time in this state), the label
 * and a details line: since when (time), for how long and, while driving, km of this drive.
 * The server keeps the state times on each position (xmState / xmSince / xmStopSince / xmTripStart).
 */
// a tracker that has never had a GPS fix reports the GPS start date (1980-01-06): not a real time
export const realTime = (time) => (time && new Date(time).getTime() >= 946684800000 ? time : null);

export const stateInfo = (device, position) => {
  const state = getState(device, position);
  const a = position?.attributes || {};
  const label = { moving: 'Moving', idle: 'Idle', static: 'Static', offline: isExpired(device) ? 'Expired' : 'Offline', inactive: 'Inactive' }[state];
  if (state === 'moving') {
    const start = a.xmState === 'moving' && realTime(a.xmSince) ? a.xmSince : null;
    const km = a.xmTripStart != null && a.totalDistance != null ? (a.totalDistance - a.xmTripStart) / 1000 : null;
    return {
      state,
      label,
      badge: `${kmh(position?.speed)} km/h`,
      details: [
        start && { icon: 'schedule', text: clockOrDate(start) },
        start && { icon: 'timer', text: shortDuration(Date.now() - start) },
        km != null && km >= 0 && { icon: 'route', text: `${km.toFixed(2)}km` },
      ].filter(Boolean),
    };
  }
  if (state === 'idle' || state === 'static') {
    const start =
      (state === 'idle' ? a.xmState === 'idle' && realTime(a.xmSince) : realTime(a.xmStopSince)) ||
      realTime(a.xmStopSince) ||
      realTime(position?.fixTime);
    const ms = start ? Date.now() - new Date(start).getTime() : null;
    return {
      state,
      label,
      badge: shortDuration(ms),
      details: start ? [{ icon: 'place', text: clockOrDate(start) }, { icon: 'timer', text: shortDuration(ms) }] : [],
    };
  }
  if (state === 'offline') {
    const ms = device?.lastUpdate ? Date.now() - new Date(device.lastUpdate).getTime() : null;
    return { state, label, badge: shortDuration(ms), details: device?.lastUpdate ? [{ icon: 'history', text: clockOrDate(device.lastUpdate) }] : [] };
  }
  return { state, label, badge: '', details: [{ icon: 'info-outline', text: 'No data from the tracker yet' }] };
};

export const kmh = (knots) => Math.round((knots || 0) * 1.852);

export const duration = (ms) => {
  if (ms == null || Number.isNaN(ms) || ms < 0) return '';
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes % 60}m`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes % 60}m`;
};

export const since = (time) => (time ? duration(Date.now() - new Date(time).getTime()) : '');

const pad = (n) => String(n).padStart(2, '0');
export const formatDateTime = (time, seconds = true) => {
  if (!time) return '--';
  if (!realTime(time)) return 'No GPS fix yet';
  const d = pkDate(time);
  const base = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return seconds ? `${base}:${pad(d.getSeconds())}` : base;
};

// AI dash cam alarms (driver camera and road camera), same words as the push notification
export const alarmLabels = {
  // tracker alarms (GT06 shock-sensor "accident" arrives as harsh braking or vibration since v2.50.0)
  sos: 'SOS',
  powerCut: 'Power cut',
  vibration: 'Vibration / shock',
  hardBraking: 'Harsh braking',
  hardAcceleration: 'Sudden speed-up',
  hardCornering: 'Sharp turn',
  accident: 'Accident',
  lowBattery: 'Low battery',
  lowPower: 'Low power',
  tampering: 'Tampering',
  removing: 'Tracker removed',
  movement: 'Vehicle moved',
  fatigueDriving: 'Driver tired / sleeping',
  yawning: 'Driver yawning',
  phoneCall: 'Driver using phone',
  smoking: 'Driver smoking',
  distraction: 'Driver not looking at the road',
  driverAbsent: 'Driver not in seat',
  cameraCovered: 'Driver camera covered',
  infraredBlocked: 'Driver eyes not visible (sunglasses)',
  seatbelt: 'Seat belt not worn',
  forwardCollision: 'Collision warning',
  laneDeparture: 'Leaving the lane',
  tooClose: 'Too close to the vehicle ahead',
  pedestrianCollision: 'Pedestrian ahead',
  frequentLaneChange: 'Changing lanes too often',
  roadSignOverspeed: 'Faster than the road sign',
  obstacle: 'Obstacle ahead',
};

// driving style and small shocks: orange, not red like a real alarm
export const softAlarms = new Set(['vibration', 'hardBraking', 'hardAcceleration', 'hardCornering', 'movement']);

export const eventLabels = {
  ignitionOn: 'Ignition on',
  ignitionOff: 'Ignition off',
  deviceOnline: 'Online',
  deviceOffline: 'Offline',
  deviceMoving: 'Moving',
  deviceStopped: 'Stopped',
  deviceOverspeed: 'Overspeed',
  geofenceEnter: 'Geofence enter',
  geofenceExit: 'Geofence exit',
  alarm: 'Alarm',
  commandResult: 'Command reply',
};
