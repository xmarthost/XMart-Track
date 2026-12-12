import { XM_TIMEZONE } from '../common/util/formatter';

// every time on the site is Pakistan time
export const pkt = (value, options) => {
  if (!value) return '';
  return new Date(value).toLocaleString('en-GB', { timeZone: XM_TIMEZONE, ...options });
};

export const pktDateTime = (value) =>
  pkt(value, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

export const pktTime = (value) =>
  pkt(value, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });

export const pktShort = (value) =>
  pkt(value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });

// "5s ago", "12m ago", "3h ago", "2d ago"
export const ago = (value) => {
  if (!value) return '-';
  const s = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

// "1h 05m", "12m 30s", "2d 4h"
export const span = (ms) => {
  if (ms == null || Number.isNaN(ms) || ms < 0) return '0s';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${s % 60}s`;
};

export const kmh = (knots) => Math.round((knots || 0) * 1.852);

export const km = (meters, digits = 1) => `${((meters || 0) / 1000).toFixed(digits)} km`;
