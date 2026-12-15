import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import {
  Autocomplete,
  Button,
  ButtonBase,
  IconButton,
  MenuItem,
  Select,
  Slider,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import ReplayIcon from '@mui/icons-material/Replay';
import StopIcon from '@mui/icons-material/Stop';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import ShareIcon from '@mui/icons-material/Share';
import PlaceIcon from '@mui/icons-material/Place';
import KeyIcon from '@mui/icons-material/VpnKey';
import SpeedIcon from '@mui/icons-material/Speed';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import RouteIcon from '@mui/icons-material/Route';
import LocalParkingIcon from '@mui/icons-material/LocalParking';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import MapView, { map } from '../map/core/MapView';
import MapMarkers from '../map/MapMarkers';
import * as maplibregl from 'maplibre-gl';
import MapScale from '../map/MapScale';
import MapGeofence from '../map/MapGeofence';
import { toMapCoordinates } from '../map/core/mapUtil';
import AddressValue from '../common/components/AddressValue';
import { loadPlayback } from './playbackData';
import useMapResize from './useMapResize';
import { prefetchRouteTiles } from './tilePrefetch';
import { SPEED_STEPS, SpeedRoute, StopPins } from './playbackLayers';
import { vehicleImageKey, vehicleTypeOf } from './vehicleTypes';
import { pkDayStart } from './useTodayKm';
import { kmh, pkt, pktTime, span } from './format';
import useScopedDevices from '../common/util/useScopedDevices';

const useStyles = makeStyles()((theme) => ({
  root: { height: '100%', display: 'flex', minHeight: 0 },
  side: {
    width: 350,
    minWidth: 350,
    display: 'flex',
    flexDirection: 'column',
    borderRight: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
    minHeight: 0,
  },
  form: {
    display: 'grid',
    gridTemplateColumns: '64px 1fr',
    alignItems: 'center',
    gap: theme.spacing(1, 1),
    padding: theme.spacing(1.5),
    borderBottom: `1px solid ${theme.palette.divider}`,
    '& .label': { fontSize: '0.76rem', color: theme.palette.text.secondary, fontWeight: 600 },
  },
  quick: { display: 'flex', gap: 4, flexWrap: 'wrap', gridColumn: '1 / 3' },
  quickChip: {
    fontSize: '0.72rem',
    fontWeight: 700,
    padding: '4px 9px',
    borderRadius: 8,
    border: `1px solid ${theme.palette.divider}`,
    cursor: 'pointer',
  },
  quickOn: {
    backgroundColor: theme.palette.primary.main,
    borderColor: theme.palette.primary.main,
    color: theme.palette.primary.contrastText,
  },
  buttons: { gridColumn: '1 / 3', display: 'flex', gap: 8 },
  segments: { flex: 1, overflowY: 'auto', padding: theme.spacing(1) },
  segment: {
    width: '100%',
    display: 'grid',
    gridTemplateColumns: '28px 1fr auto',
    gap: 8,
    alignItems: 'start',
    textAlign: 'left',
    padding: theme.spacing(1),
    borderRadius: 10,
    marginBottom: 6,
    border: `1px solid ${theme.palette.divider}`,
    '&:hover': { backgroundColor: theme.palette.action.hover },
  },
  segIcon: {
    width: 26,
    height: 26,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    fontSize: '0.72rem',
    fontWeight: 800,
  },
  segText: { fontSize: '0.74rem', minWidth: 0 },
  segAddr: {
    fontSize: '0.7rem',
    color: theme.palette.text.secondary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  main: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' },
  map: { position: 'relative', flex: 1, minHeight: 0 },
  player: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 14,
    zIndex: 5,
    borderRadius: 14,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 8px 24px rgba(15,23,42,0.18)',
    padding: theme.spacing(1, 1.5),
  },
  controls: { display: 'flex', alignItems: 'center', gap: theme.spacing(1) },
  play: {
    width: 46,
    height: 46,
    borderRadius: '50%',
    backgroundColor: '#DC2626',
    color: '#fff',
    boxShadow: '0 6px 14px rgba(220,38,38,0.35)',
    '&:hover': { backgroundColor: '#B91C1C' },
  },
  round: {
    width: 32,
    height: 32,
    borderRadius: '50%',
    backgroundColor: '#FEE2E2',
    color: '#DC2626',
    '&:hover': { backgroundColor: '#FECACA' },
  },
  speedChip: {
    fontSize: '0.72rem',
    fontWeight: 800,
    padding: '4px 8px',
    borderRadius: 8,
    border: '1px solid #FCA5A5',
    color: '#DC2626',
  },
  speedOn: { backgroundColor: '#DC2626', color: '#fff' },
  info: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(0.5, 2),
    marginTop: 4,
    paddingTop: 6,
    borderTop: `1px dashed ${theme.palette.divider}`,
    fontSize: '0.78rem',
    '& > span': { display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' },
    '& svg': { fontSize: 15 },
  },
  address: {
    flex: 1,
    minWidth: 200,
    overflow: 'hidden',
    '& .t': { overflow: 'hidden', textOverflow: 'ellipsis' },
  },
  legend: {
    position: 'absolute',
    left: 16,
    top: 12,
    zIndex: 5,
    padding: '6px 10px',
    borderRadius: 10,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 4px 14px rgba(15,23,42,0.14)',
  },
  legendBar: {
    display: 'flex',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    width: 220,
    marginTop: 4,
  },
  legendLabels: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '0.62rem',
    color: theme.palette.text.secondary,
  },
  bottom: {
    borderTop: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
  },
  bottomHead: {
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0, 1),
    minHeight: 40,
  },
  summary: {
    display: 'grid',
    gridTemplateColumns: '260px minmax(0, 1fr) 200px',
    gap: theme.spacing(2),
    padding: theme.spacing(1, 2, 2),
    height: 230,
  },
  metric: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '0.78rem',
    padding: '4px 0',
    borderBottom: `1px dashed ${theme.palette.divider}`,
    '& b': { fontWeight: 800 },
  },
  card: {
    borderRadius: 10,
    padding: '6px 10px',
    marginBottom: 6,
    color: '#fff',
    background: 'linear-gradient(135deg, #0F172A, #1E3A5F)',
    '& .v': { fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.1 },
    '& .l': { fontSize: '0.6rem', letterSpacing: '0.08em', opacity: 0.8 },
  },
  logs: { height: 230, overflowY: 'auto', padding: theme.spacing(0, 2, 1) },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.74rem',
    '& th': {
      textAlign: 'left',
      color: theme.palette.text.secondary,
      fontWeight: 700,
      padding: '4px 6px',
      position: 'sticky',
      top: 0,
      backgroundColor: theme.palette.background.paper,
    },
    '& td': {
      padding: '3px 6px',
      borderBottom: `1px solid ${theme.palette.divider}`,
      whiteSpace: 'nowrap',
    },
    '& tr:hover td': { backgroundColor: theme.palette.action.hover, cursor: 'pointer' },
  },
  empty: {
    padding: theme.spacing(3),
    textAlign: 'center',
    color: theme.palette.text.secondary,
    fontSize: '0.85rem',
  },
}));

const RANGES = [
  ['today', 'Today'],
  ['yesterday', 'Yesterday'],
  ['2', '2 Days Ago'],
  ['3', '3 Days Ago'],
  ['5', 'Last 5 Days'],
  ['custom', 'Custom'],
];

const rangeOf = (key) => {
  if (key === 'today') return [pkDayStart(), new Date()];
  if (key === 'yesterday') return [pkDayStart(1), pkDayStart()];
  if (key === '2') return [pkDayStart(2), pkDayStart(1)];
  if (key === '3') return [pkDayStart(3), pkDayStart(2)];
  if (key === '5') return [pkDayStart(4), new Date()];
  return null;
};

// "2026-12-12T08:30" in Pakistan time for <input type=datetime-local>
const toLocalInput = (date) => {
  const p = (n) => String(n).padStart(2, '0');
  const d = new Date(date.getTime() + 5 * 3600000);
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
};
const fromLocalInput = (value) => new Date(`${value}:00+05:00`);

const SPEEDS = [1, 2, 4, 8, 16];
const BASE = 30; // 1x = 30 seconds of the trip per second

const STOP_FILTERS = [
  [2, '> 2 min'],
  [5, '> 5 min'],
  [10, '> 10 min'],
  [30, '> 30 min'],
];

const PlaybackPage = () => {
  const { classes, cx } = useStyles();
  const [searchParams, setSearchParams] = useSearchParams();
  const devices = useSelector((state) => state.devices.items);
  const scoped = useScopedDevices(); // the vehicle list: the chosen customer's only
  const selectedId = useSelector((state) => state.devices.selectedId);

  const initialRange = searchParams.get('from') ? 'custom' : 'today';
  const [deviceId, setDeviceId] = useState(
    Number(searchParams.get('deviceId')) ||
      (scoped[selectedId] ? selectedId : Number(Object.keys(scoped)[0])) ||
      selectedId ||
      null,
  );
  const [range, setRange] = useState(initialRange);
  const [from, setFrom] = useState(
    searchParams.get('from') ? new Date(searchParams.get('from')) : pkDayStart(),
  );
  const [to, setTo] = useState(
    searchParams.get('to') ? new Date(searchParams.get('to')) : new Date(),
  );
  const [minStop, setMinStop] = useState(2);
  const [request, setRequest] = useState(deviceId ? { deviceId, from, to } : null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(true);

  const [time, setTime] = useState(0); // playback clock (ms)
  const [playing, setPlaying] = useState(false);
  const [mult, setMult] = useState(4);
  const [follow, setFollow] = useState(true);
  const [tab, setTab] = useState('summary');
  const [bottomOpen, setBottomOpen] = useState(true);

  const pickRange = (key) => {
    setRange(key);
    const r = rangeOf(key);
    if (r) {
      setFrom(r[0]);
      setTo(r[1]);
      if (deviceId) setRequest({ deviceId, from: r[0], to: r[1] });
    }
  };

  // the route is drawn as soon as it arrives; trips and parkings follow (see playbackData.js)
  const [error, setError] = useState(null);
  const [fitKey, setFitKey] = useState(0);
  useEffect(() => {
    if (!request) return undefined;
    let active = true;
    setLoading(true);
    setPlaying(false);
    setError(null);
    setData(null);
    const job = loadPlayback(request.deviceId, request.from, request.to);
    job.route
      .then((route) => {
        if (!active) return;
        const list = route.filter((p) => p.latitude || p.longitude);
        setData((d) => ({ trips: null, stops: null, ...d, positions: list }));
        setTime(list.length ? new Date(list[0].fixTime).getTime() : 0);
        setVisible(true);
        setFitKey((k) => k + 1);
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    job.trips
      .then((trips) => active && setData((d) => ({ positions: [], stops: null, ...d, trips })))
      .catch(() => active && setData((d) => ({ positions: [], stops: null, ...d, trips: [] })));
    job.stops
      .then((list) => active && setData((d) => ({ positions: [], trips: null, ...d, stops: list })))
      .catch(() => active && setData((d) => ({ positions: [], trips: null, ...d, stops: [] })));
    return () => {
      active = false;
    };
  }, [request]);

  // the whole route fits in the part of the map that is not covered by the player and the legend
  useEffect(() => {
    const list = data?.positions;
    if (!fitKey || !list?.length) return undefined;
    const timer = setTimeout(() => {
      map.resize();
      const coords = list.map((p) => toMapCoordinates(p.longitude, p.latitude));
      const bounds = coords.reduce(
        (box, c) => box.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0]),
      );
      map.fitBounds(bounds, {
        padding: { top: 90, bottom: 190, left: 50, right: 70 },
        maxZoom: 16,
        duration: 500,
      });
      // load the streets along the route at the zoom used while playing
      prefetchRouteTiles(coords, [15, 16]);
    }, 60);
    return () => clearTimeout(timer);
    // only when a new route has been loaded
  }, [fitKey]);
  useMapResize('xm-play-map');

  const positions = useMemo(() => data?.positions || [], [data]);
  const times = useMemo(() => positions.map((p) => new Date(p.fixTime).getTime()), [positions]);
  const startTime = times[0] || 0;
  const endTime = times[times.length - 1] || 0;

  const stops = useMemo(
    () =>
      (data?.stops || []).filter(
        (s) => (s.latitude || s.longitude) && (s.duration || 0) >= minStop * 60000,
      ),
    [data, minStop],
  );

  const segments = useMemo(
    () =>
      [
        ...(data?.trips || []).map((t) => ({ ...t, kind: 'trip' })),
        ...stops.map((s, i) => ({ ...s, kind: 'stop', number: i + 1 })),
      ].sort((a, b) => new Date(a.startTime) - new Date(b.startTime)),
    [data, stops],
  );

  // index of the last point at or before the clock, and the interpolated point
  const index = useMemo(() => {
    let lo = 0;
    let hi = times.length - 1;
    if (hi < 0) return -1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (times[mid] <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }, [times, time]);

  const current = useMemo(() => {
    if (index < 0) return null;
    const a = positions[index];
    const b = positions[index + 1];
    if (!b || times[index + 1] === times[index]) return a;
    const k = Math.min(1, Math.max(0, (time - times[index]) / (times[index + 1] - times[index])));
    // long gaps (tracker off) are not animated across
    if (times[index + 1] - times[index] > 10 * 60000) return a;
    return {
      ...a,
      latitude: a.latitude + (b.latitude - a.latitude) * k,
      longitude: a.longitude + (b.longitude - a.longitude) * k,
      course: b.course ?? a.course,
    };
  }, [positions, times, index, time]);

  // the clock runs while playing
  const last = useRef(0);
  useEffect(() => {
    if (!playing) return undefined;
    last.current = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = now - last.current;
      last.current = now;
      setTime((t) => {
        const next = t + dt * BASE * mult;
        if (next >= endTime) {
          setPlaying(false);
          return endTime;
        }
        return next;
      });
    }, 50);
    return () => clearInterval(timer);
  }, [playing, mult, endTime]);

  // follow the vehicle
  useEffect(() => {
    if (!follow || !playing || !current) return;
    const point = toMapCoordinates(current.longitude, current.latitude);
    const bounds = map.getBounds();
    const pad = 0.2;
    const w = bounds.getEast() - bounds.getWest();
    const h = bounds.getNorth() - bounds.getSouth();
    if (
      point[0] < bounds.getWest() + w * pad ||
      point[0] > bounds.getEast() - w * pad ||
      point[1] < bounds.getSouth() + h * pad ||
      point[1] > bounds.getNorth() - h * pad
    ) {
      map.easeTo({ center: point, duration: 400 });
    }
  }, [current, follow, playing]);

  // totals so far
  const progress = useMemo(() => {
    if (index < 0) return null;
    const a = positions[0]?.attributes?.totalDistance;
    const b = positions[index]?.attributes?.totalDistance;
    const distance = a != null && b != null ? b - a : 0;
    const elapsed = Math.max(0, time - startTime);
    return { distance, elapsed, average: elapsed > 0 ? distance / 1000 / (elapsed / 3600000) : 0 };
  }, [positions, index, time, startTime]);

  const metrics = useMemo(() => {
    const trips = data?.trips || [];
    let idle = 0;
    let over = 0;
    let wasOver = false;
    positions.forEach((p, i) => {
      const fast = kmh(p.speed) > 80;
      if (fast && !wasOver) over += 1;
      wasOver = fast;
      if (i > 0 && p.attributes?.ignition && kmh(p.speed) < 3) {
        const dt = times[i] - times[i - 1];
        if (dt < 10 * 60000) idle += dt;
      }
    });
    const totalA = positions[0]?.attributes?.totalDistance;
    const totalB = positions[positions.length - 1]?.attributes?.totalDistance;
    const distance =
      totalA != null && totalB != null
        ? totalB - totalA
        : trips.reduce((s, t) => s + (t.distance || 0), 0);
    const driving = trips.reduce((s, t) => s + (t.duration || 0), 0);
    return {
      distance,
      driving,
      idle,
      parking: stops.reduce((s, t) => s + (t.duration || 0), 0),
      parkings: stops.length,
      top: positions.reduce((m, p) => Math.max(m, kmh(p.speed)), 0),
      average: driving > 0 ? distance / 1000 / (driving / 3600000) : 0,
      over,
    };
  }, [data, positions, times, stops]);

  const chart = useMemo(() => {
    const step = Math.max(1, Math.floor(positions.length / 600));
    const result = [];
    positions
      .filter((_, i) => i % step === 0)
      .forEach((p) => {
        const t = new Date(p.fixTime).getTime();
        const last = result[result.length - 1];
        // a gap without data (parked, tracker asleep) is drawn as 0 km/h, not as a slope
        if (last && t - last.t > 5 * 60000) {
          result.push({ t: last.t + 1000, speed: 0 }, { t: t - 1000, speed: 0 });
        }
        result.push({ t, speed: kmh(p.speed) });
      });
    return result;
  }, [positions]);

  const seek = useCallback((value) => {
    setTime(new Date(value).getTime());
  }, []);

  const device = devices[deviceId];
  const options = useMemo(
    () => Object.values(scoped).sort((a, b) => a.name.localeCompare(b.name)),
    [scoped],
  );

  const exportCsv = () => {
    const rows = [
      ['Type', 'Start', 'End', 'Duration (min)', 'Distance (km)', 'Start address', 'End address'],
    ];
    segments.forEach((s) =>
      rows.push([
        s.kind === 'trip' ? 'Driving' : 'Parking',
        pkt(s.startTime),
        pkt(s.endTime),
        Math.round((s.duration || 0) / 60000),
        ((s.distance || 0) / 1000).toFixed(2),
        s.startAddress || s.address || '',
        s.endAddress || '',
      ]),
    );
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `${device?.name || 'trip'}-playback.csv`;
    link.click();
  };

  const share = () => {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({
      deviceId,
      from: from.toISOString(),
      to: to.toISOString(),
    }).toString();
    navigator.clipboard?.writeText(url.toString());
  };

  const show = () => {
    if (!deviceId) return;
    setSearchParams({ deviceId }, { replace: true });
    setRequest({ deviceId, from, to });
  };

  const marker =
    current && device
      ? [
          {
            id: 1,
            deviceId,
            latitude: current.latitude,
            longitude: current.longitude,
            image: vehicleImageKey(
              vehicleTypeOf(device),
              kmh(current.speed) > 2 ? 'moving' : 'static',
            ),
            rotation: current.course,
            rotate: true,
            title: `${device.name} (${kmh(current.speed)} km/h)`,
          },
        ]
      : [];

  return (
    <div className={classes.root}>
      <div className={classes.side}>
        <div className={classes.form}>
          <span className="label">Vehicle</span>
          <Autocomplete
            size="small"
            options={options}
            value={device || null}
            getOptionLabel={(o) => o.name}
            getOptionKey={(o) => o.id}
            onChange={(_, v) => v && setDeviceId(v.id)}
            renderInput={(params) => <TextField {...params} placeholder="Choose a vehicle" />}
          />
          <div className={classes.quick}>
            {RANGES.map(([key, label]) => (
              <span
                key={key}
                className={cx(classes.quickChip, range === key && classes.quickOn)}
                onClick={() => pickRange(key)}
              >
                {label}
              </span>
            ))}
          </div>
          <span className="label">From</span>
          <TextField
            size="small"
            type="datetime-local"
            value={toLocalInput(from)}
            onChange={(e) => {
              setRange('custom');
              setFrom(fromLocalInput(e.target.value));
            }}
          />
          <span className="label">To</span>
          <TextField
            size="small"
            type="datetime-local"
            value={toLocalInput(to)}
            onChange={(e) => {
              setRange('custom');
              setTo(fromLocalInput(e.target.value));
            }}
          />
          <span className="label">Stops</span>
          <Select size="small" value={minStop} onChange={(e) => setMinStop(e.target.value)}>
            {STOP_FILTERS.map(([value, label]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </Select>
          <div className={classes.buttons}>
            <Button
              variant="contained"
              disableElevation
              onClick={show}
              disabled={!deviceId || loading}
            >
              {loading ? 'Loading…' : 'Show'}
            </Button>
            <Button variant="outlined" onClick={() => setVisible(!visible)} disabled={!data}>
              {visible ? 'Hide' : 'Show route'}
            </Button>
            <Button variant="outlined" onClick={exportCsv} disabled={!segments.length}>
              Export
            </Button>
          </div>
        </div>
        <div className={classes.segments}>
          {data && (data.trips === null || data.stops === null) && (
            <Typography className={classes.empty}>Loading trips and parkings…</Typography>
          )}
          {data && data.trips !== null && data.stops !== null && !segments.length && (
            <Typography className={classes.empty}>No trips in this time.</Typography>
          )}
          {error && (
            <Typography className={classes.empty} color="error">
              {`Could not load the playback: ${error}`}
            </Typography>
          )}
          {segments.map((s) => (
            <ButtonBase
              key={`${s.kind}-${s.startTime}`}
              className={classes.segment}
              onClick={() => seek(s.startTime)}
            >
              <span
                className={classes.segIcon}
                style={{ backgroundColor: s.kind === 'trip' ? '#2563EB' : '#DC2626' }}
              >
                {s.kind === 'trip' ? <DirectionsCarIcon sx={{ fontSize: 15 }} /> : s.number}
              </span>
              <div className={classes.segText}>
                <div style={{ fontWeight: 700 }}>
                  {`${pkt(s.startTime, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })} · ${s.kind === 'trip' ? 'Driving' : 'Parking'}`}
                </div>
                <div className={classes.segAddr}>
                  <span style={{ color: '#16A34A' }}>● </span>
                  {s.startAddress ||
                    s.address ||
                    `${(s.startLat ?? s.latitude)?.toFixed?.(5) || ''}, ${(s.startLon ?? s.longitude)?.toFixed?.(5) || ''}`}
                </div>
                {s.kind === 'trip' && (
                  <div className={classes.segAddr}>
                    <span style={{ color: '#DC2626' }}>● </span>
                    {s.endAddress || `${s.endLat?.toFixed(5) || ''}, ${s.endLon?.toFixed(5) || ''}`}
                  </div>
                )}
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.72rem' }}>
                <div style={{ fontWeight: 800 }}>{span(s.duration)}</div>
                {s.kind === 'trip' && <div>{`${((s.distance || 0) / 1000).toFixed(2)} km`}</div>}
              </div>
            </ButtonBase>
          ))}
        </div>
      </div>

      <div className={classes.main}>
        <div className={classes.map} id="xm-play-map">
          <MapView>
            <MapGeofence />
            {visible && <SpeedRoute positions={positions} upTo={index} />}
            {visible && (
              <StopPins
                stops={stops}
                start={positions[0]}
                end={positions.length > 1 ? positions[positions.length - 1] : null}
                onClick={(i) => {
                  if (i >= 0 && stops[i]) seek(stops[i].startTime);
                }}
              />
            )}
            <MapMarkers markers={marker} showTitles />
          </MapView>
          <MapScale />
          <div className={classes.legend}>
            <Typography variant="caption" fontWeight={700}>
              Speed (km/h)
            </Typography>
            <div className={classes.legendBar}>
              {SPEED_STEPS.map((s) => (
                <span key={s.label} style={{ flex: 1, backgroundColor: s.color }} />
              ))}
            </div>
            <div className={classes.legendLabels}>
              {SPEED_STEPS.map((s) => (
                <span key={s.label}>{s.label}</span>
              ))}
            </div>
          </div>
          {positions.length > 0 && (
            <div className={classes.player}>
              <div className={classes.controls}>
                <IconButton
                  className={classes.play}
                  onClick={() => {
                    if (time >= endTime) setTime(startTime);
                    if (!playing && current) {
                      const zoom = Math.round(Math.max(map.getZoom(), 15));
                      if (zoom > 16 && data?.positions) {
                        prefetchRouteTiles(
                          data.positions.map((p) => toMapCoordinates(p.longitude, p.latitude)),
                          [zoom],
                        );
                      }
                      // playing: come close to the vehicle so streets and places can be read
                      map.easeTo({
                        center: toMapCoordinates(current.longitude, current.latitude),
                        zoom: Math.max(map.getZoom(), 15),
                        duration: 700,
                      });
                    }
                    setPlaying(!playing);
                  }}
                >
                  {playing ? <PauseIcon /> : <PlayArrowIcon />}
                </IconButton>
                <Slider
                  size="small"
                  min={startTime}
                  max={endTime}
                  value={Math.min(endTime, Math.max(startTime, time))}
                  onChange={(_, v) => setTime(v)}
                  sx={{ color: '#DC2626', mx: 1 }}
                />
                <Typography variant="caption" sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                  {pktTime(time)}
                </Typography>
                {SPEEDS.map((s) => (
                  <ButtonBase
                    key={s}
                    className={cx(classes.speedChip, mult === s && classes.speedOn)}
                    onClick={() => setMult(s)}
                  >
                    {`${s}x`}
                  </ButtonBase>
                ))}
                <Tooltip title="Play from the start">
                  <IconButton
                    className={classes.round}
                    onClick={() => {
                      setTime(startTime);
                      setPlaying(true);
                    }}
                  >
                    <ReplayIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={follow ? 'Following the vehicle' : 'Follow the vehicle'}>
                  <IconButton
                    className={classes.round}
                    style={follow ? { backgroundColor: '#DC2626', color: '#fff' } : undefined}
                    onClick={() => setFollow(!follow)}
                  >
                    <MyLocationIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Stop">
                  <IconButton
                    className={classes.round}
                    onClick={() => {
                      setPlaying(false);
                      setTime(startTime);
                    }}
                  >
                    <StopIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Copy a link to this trip">
                  <IconButton className={classes.round} onClick={share}>
                    <ShareIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </div>
              {current && (
                <div className={classes.info}>
                  <span className={classes.address}>
                    <PlaceIcon color="error" />
                    <span className="t">
                      {/* each in its own element, so a page translator cannot break the switch */}
                      {playing ? (
                        <span key="coords">
                          {`${current.latitude.toFixed(5)}, ${current.longitude.toFixed(5)}`}
                        </span>
                      ) : (
                        <span key="address">
                          <AddressValue
                            latitude={positions[index].latitude}
                            longitude={positions[index].longitude}
                            originalAddress={positions[index].address}
                            auto
                          />
                        </span>
                      )}
                    </span>
                  </span>
                  <span>
                    <KeyIcon color={current.attributes?.ignition ? 'success' : 'disabled'} />
                    {current.attributes?.ignition == null
                      ? 'ACC -'
                      : current.attributes.ignition
                        ? 'ON'
                        : 'OFF'}
                  </span>
                  <span>
                    <SpeedIcon color="primary" />
                    {`${kmh(current.speed)} km/h`}
                  </span>
                  <span>
                    <TimerIcon color="primary" />
                    {span(progress?.elapsed)}
                  </span>
                  <span title="Average speed so far">{`Avg ${Math.round(progress?.average || 0)} km/h`}</span>
                  <span>
                    <RouteIcon color="primary" />
                    {`${((progress?.distance || 0) / 1000).toFixed(2)} km`}
                  </span>
                  <span
                    style={{ color: '#64748B' }}
                  >{`of ${(metrics.distance / 1000).toFixed(2)} km`}</span>
                </div>
              )}
            </div>
          )}
          {data && !positions.length && (
            <div className={classes.player}>
              <Typography className={classes.empty}>
                {`No positions for ${device?.name || 'this vehicle'} in this time.`}
              </Typography>
            </div>
          )}
        </div>

        <div className={classes.bottom}>
          <div className={classes.bottomHead}>
            <Tabs
              value={tab}
              onChange={(_, v) => {
                setTab(v);
                setBottomOpen(true);
              }}
              sx={{
                minHeight: 40,
                '& .MuiTab-root': { minHeight: 40, textTransform: 'none', fontWeight: 700 },
              }}
            >
              <Tab value="summary" label="Summary" />
              <Tab value="logs" label="Logs" />
            </Tabs>
            <IconButton size="small" onClick={() => setBottomOpen(!bottomOpen)}>
              {bottomOpen ? <ExpandMoreIcon /> : <ExpandLessIcon />}
            </IconButton>
            <div style={{ flex: 1 }} />
            <Typography variant="caption" color="textSecondary">
              <LocalParkingIcon sx={{ fontSize: 14, verticalAlign: 'middle' }} />
              {` ${metrics.parkings} parkings • ${(data?.trips || []).length} trips`}
            </Typography>
          </div>
          {bottomOpen && tab === 'summary' && (
            <div className={classes.summary}>
              <div>
                <Typography variant="subtitle2" fontWeight={800} gutterBottom>
                  Driving metrics
                </Typography>
                <div className={classes.metric}>
                  <span>Distance</span>
                  <b>{`${(metrics.distance / 1000).toFixed(2)} km`}</b>
                </div>
                <div className={classes.metric}>
                  <span>Average speed</span>
                  <b>{`${metrics.average.toFixed(1)} km/h`}</b>
                </div>
                <div className={classes.metric}>
                  <span>Top speed</span>
                  <b>{`${metrics.top} km/h`}</b>
                </div>
                <div className={classes.metric}>
                  <span>Driving time</span>
                  <b>{span(metrics.driving)}</b>
                </div>
                <div className={classes.metric}>
                  <span>Idle time (engine on, standing)</span>
                  <b>{span(metrics.idle)}</b>
                </div>
                <div className={classes.metric}>
                  <span>Parking time</span>
                  <b>{span(metrics.parking)}</b>
                </div>
                <div className={classes.metric}>
                  <span>Parkings</span>
                  <b>{metrics.parkings}</b>
                </div>
                <div className={classes.metric}>
                  <span>Over 80 km/h</span>
                  <b>{`${metrics.over} times`}</b>
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <Typography variant="subtitle2" fontWeight={800}>
                  Speed
                </Typography>
                <ResponsiveContainer width="100%" height={190}>
                  <AreaChart
                    data={chart}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    onClick={(e) => e?.activeLabel && seek(e.activeLabel)}
                  >
                    <defs>
                      <linearGradient id="xmSpeed" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0" stopColor="#DC2626" stopOpacity={0.35} />
                        <stop offset="1" stopColor="#DC2626" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="t"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={(v) =>
                        pkt(v, { hour: '2-digit', minute: '2-digit', hour12: false })
                      }
                      fontSize={10}
                    />
                    <YAxis fontSize={10} />
                    <ChartTooltip
                      labelFormatter={(v) => pktTime(v)}
                      formatter={(v) => [`${v} km/h`, 'Speed']}
                    />
                    <Area
                      type="linear"
                      dataKey="speed"
                      stroke="#DC2626"
                      strokeWidth={1.4}
                      fill="url(#xmSpeed)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div>
                <div className={classes.card}>
                  <div className="l">DISTANCE</div>
                  <div className="v">{`${(metrics.distance / 1000).toFixed(1)} km`}</div>
                </div>
                <div className={classes.card}>
                  <div className="l">TOP SPEED</div>
                  <div className="v">{`${metrics.top} km/h`}</div>
                </div>
                <div className={classes.card}>
                  <div className="l">DRIVING TIME</div>
                  <div className="v">{span(metrics.driving)}</div>
                </div>
                <div className={classes.card}>
                  <div className="l">OVER 80 KM/H</div>
                  <div className="v">{`${metrics.over} times`}</div>
                </div>
              </div>
            </div>
          )}
          {bottomOpen && tab === 'logs' && (
            <div className={classes.logs}>
              <table className={classes.table}>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Speed</th>
                    <th>ACC</th>
                    <th>Satellites</th>
                    <th>Latitude, Longitude</th>
                    <th>Address</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.slice(0, 2000).map((p) => (
                    <tr key={p.id} onClick={() => seek(p.fixTime)}>
                      <td>
                        {pkt(p.fixTime, {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: true,
                        })}
                      </td>
                      <td>{`${kmh(p.speed)} km/h`}</td>
                      <td>
                        {p.attributes?.ignition == null
                          ? '-'
                          : p.attributes.ignition
                            ? 'ON'
                            : 'OFF'}
                      </td>
                      <td>{p.attributes?.sat ?? '-'}</td>
                      <td>{`${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`}</td>
                      <td>{p.address || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!positions.length && (
                <Typography className={classes.empty}>No positions.</Typography>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlaybackPage;
