import dayjs from 'dayjs';
import { brand } from '../theme/palette';

// Speeds under this value (knots) are treated as stationary to filter GPS drift.
const MOVING_THRESHOLD_KNOTS = 1.5;

// the same colours for every customer, theme and screen (app and website)
export const stateColors = {
  moving: brand.green,
  idle: '#F59E0B',
  static: brand.blue,
  offline: brand.red,
  inactive: '#94A3B8',
};

// a vehicle whose subscription (expiry set by the dealer) has ended: shown red, it stops updating
export const isExpired = (device) =>
  Boolean(device?.expirationTime) && new Date(device.expirationTime).getTime() < Date.now();

// minutes a vehicle may stay silent before it counts as offline (parked trackers report less often)
const SILENT_MINUTES = 35;

export const getDeviceState = (device, position) => {
  if (isExpired(device)) {
    return 'offline';
  }
  if (!device) {
    return 'inactive';
  }
  // "inactive" only for a tracker that never sent anything; one that stopped reporting is offline
  if (!device.lastUpdate && !position) {
    return 'inactive';
  }
  if (device.status === 'offline') {
    return 'offline';
  }
  if (device.status !== 'online') {
    const age = device.lastUpdate ? Date.now() - new Date(device.lastUpdate).getTime() : Infinity;
    if (age > SILENT_MINUTES * 60 * 1000) {
      return 'offline';
    }
  }
  // "moving" only from a recent GPS fix: an old fix (tracker not reporting) is not shown as driving
  const fresh =
    position?.fixTime && Date.now() - new Date(position.fixTime).getTime() < 3 * 60 * 1000;
  if (position && fresh) {
    const { motion } = position.attributes || {};
    if (motion === true || (motion === undefined && position.speed > MOVING_THRESHOLD_KNOTS)) {
      return 'moving';
    }
  }
  return position?.attributes?.ignition ? 'idle' : 'static';
};

export const stateTab = (state) =>
  state === 'moving' || state === 'idle' || state === 'static' ? 'online' : state;

export const stateLabels = {
  moving: 'Moving',
  idle: 'Idle',
  static: 'Static',
  offline: 'Offline',
  inactive: 'Inactive',
};

// "25m27s", "16h17m", "2d23h"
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

const clockOrDate = (time) => {
  if (!time) return '';
  const d = dayjs(time);
  return d.isSame(dayjs(), 'day') ? d.format('HH:mm:ss') : d.format('YYYY-MM-DD');
};

// badge (speed or time in this state) and details (since when, how long, km of this drive); the
// server keeps the state times on each position (xmState / xmSince / xmStopSince / xmTripStart)
export const stateInfo = (device, position) => {
  const state = getDeviceState(device, position);
  const a = position?.attributes || {};
  if (state === 'moving') {
    const start = a.xmState === 'moving' && a.xmSince ? a.xmSince : null;
    const km =
      a.xmTripStart != null && a.totalDistance != null
        ? (a.totalDistance - a.xmTripStart) / 1000
        : null;
    return {
      state,
      badge: `${Math.round((position?.speed || 0) * 1.852)} km/h`,
      details: [
        start && { key: 'start', text: clockOrDate(start) },
        start && { key: 'for', text: shortDuration(Date.now() - start) },
        km != null && km >= 0 && { key: 'km', text: `${km.toFixed(2)} km` },
      ].filter(Boolean),
    };
  }
  if (state === 'idle' || state === 'static') {
    const start =
      (state === 'idle' ? a.xmState === 'idle' && a.xmSince : a.xmStopSince) ||
      a.xmStopSince ||
      position?.fixTime;
    const ms = start ? Date.now() - new Date(start).getTime() : null;
    return {
      state,
      badge: shortDuration(ms),
      details: start
        ? [
            { key: 'start', text: clockOrDate(start) },
            { key: 'for', text: shortDuration(ms) },
          ]
        : [],
    };
  }
  if (state === 'offline') {
    const ms = device?.lastUpdate ? Date.now() - new Date(device.lastUpdate).getTime() : null;
    return {
      state,
      badge: shortDuration(ms),
      details: device?.lastUpdate ? [{ key: 'start', text: clockOrDate(device.lastUpdate) }] : [],
    };
  }
  return { state, badge: '', details: [{ key: 'none', text: 'No data from the tracker yet' }] };
};

export const formatDurationShort = (milliseconds) => {
  if (milliseconds == null || Number.isNaN(milliseconds) || milliseconds < 0) {
    return '';
  }
  const minutes = Math.floor(milliseconds / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins}m`;
};

export const sinceNow = (time) => (time ? formatDurationShort(dayjs().diff(dayjs(time))) : '');

export const daysUntil = (time) => (time ? dayjs(time).diff(dayjs(), 'day') : null);
