import { getDeviceState, isExpired, stateColors } from '../common/util/xmartStatus';

// status keys of the new design: the XMart states plus "expired" (subscription ended)
export const STATUS_ROWS = [
  { key: 'all', label: 'All', color: '#2563EB' },
  { key: 'moving', label: 'Moving', color: stateColors.moving },
  { key: 'static', label: 'Stopped', color: stateColors.static },
  { key: 'idle', label: 'Idle', color: stateColors.idle },
  { key: 'offline', label: 'Offline', color: stateColors.offline },
  { key: 'inactive', label: 'Not Connected', color: stateColors.inactive },
  { key: 'expired', label: 'Expired', color: '#7C3AED' },
];

export const statusLabel = Object.fromEntries(STATUS_ROWS.map((r) => [r.key, r.label]));
export const statusColor = Object.fromEntries(STATUS_ROWS.map((r) => [r.key, r.color]));

export const liveStatus = (device, position) =>
  isExpired(device) ? 'expired' : getDeviceState(device, position);

// colour of the map icon: expired vehicles are drawn like offline ones
export const iconState = (status) => (status === 'expired' ? 'offline' : status);

// since when the vehicle stands still (0 while moving)
export const stopSince = (device, position) => {
  const a = position?.attributes || {};
  return a.xmStopSince || position?.fixTime || device?.lastUpdate || null;
};
