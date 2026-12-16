import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import * as maplibregl from 'maplibre-gl';
import { IconButton, LinearProgress, MenuItem, Select, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import { map } from '../map/core/MapView';
import { toMapCoordinates } from '../map/core/mapUtil';
import usePersistedState from '../common/util/usePersistedState';
import { devicesActions } from '../store';
import { kmh } from './format';

// TV Mode: the map shows the moving vehicles one after another, each for a minute or more, with a
// different camera each time (street, city, 3D chase, drone). Between two vehicles the map zooms out
// to all moving vehicles and names the next one. Made for a TV or a laptop on the office wall.

const OVERVIEW_MS = 7000;
const WAIT_MS = 15000;

export const CAMERAS = {
  street: { label: 'Street', zoom: 17.2, pitch: 0 },
  city: { label: 'City', zoom: 14.6, pitch: 0 },
  chase: { label: '3D Chase', zoom: 16.6, pitch: 58, heading: true },
  drone: { label: 'Drone', zoom: 15.4, pitch: 62, spin: true },
};

const useStyles = makeStyles()((theme) => ({
  card: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    zIndex: 6,
    width: 400,
    maxWidth: 'calc(100% - 32px)',
    padding: theme.spacing(1.75, 2),
    borderRadius: 16,
    color: '#fff',
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    backdropFilter: 'blur(6px)',
    boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
  },
  head: { display: 'flex', alignItems: 'center', gap: theme.spacing(1) },
  badge: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: '0.72rem',
    fontWeight: 800,
    letterSpacing: '0.08em',
    padding: '3px 8px',
    borderRadius: 999,
    backgroundColor: '#DC2626',
  },
  live: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#fff',
    animation: 'xmTvBlink 1.2s infinite',
    '@keyframes xmTvBlink': { '50%': { opacity: 0.2 } },
  },
  count: { fontSize: '0.78rem', opacity: 0.75, flex: 1 },
  button: { color: '#fff', padding: 6 },
  name: { fontSize: '1.7rem', fontWeight: 800, lineHeight: 1.15, marginTop: theme.spacing(1) },
  sub: { fontSize: '0.85rem', opacity: 0.75 },
  facts: { display: 'flex', gap: theme.spacing(3), marginTop: theme.spacing(1.25) },
  big: { fontSize: '1.6rem', fontWeight: 800, lineHeight: 1.1 },
  small: { fontSize: '0.72rem', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.06em' },
  progress: {
    marginTop: theme.spacing(1.5),
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.18)',
    '& .MuiLinearProgress-bar': { backgroundColor: '#2DD4BF' },
  },
  settings: {
    display: 'flex',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1.25),
    '& .MuiInputBase-root': {
      color: '#fff',
      fontSize: '0.78rem',
      backgroundColor: 'rgba(255,255,255,0.1)',
      borderRadius: 8,
    },
    '& .MuiSelect-icon': { color: '#fff' },
    '& fieldset': { border: 'none' },
    '& .MuiSelect-select': { padding: '5px 28px 5px 10px !important' },
  },
}));

const shuffle = (list) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const fitTo = (positions) => {
  if (!positions.length) return;
  const coords = positions.map((p) => toMapCoordinates(p.longitude, p.latitude));
  const bounds = coords.reduce(
    (b, c) => b.extend(c),
    new maplibregl.LngLatBounds(coords[0], coords[0]),
  );
  map.fitBounds(bounds, { padding: 90, maxZoom: 13, pitch: 0, bearing: 0, duration: 2200 });
};

const TvMode = ({ moving, allPositions, positions, devices, todayKm, onStop }) => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const [seconds, setSeconds] = usePersistedState('xmTvSeconds', 60);
  const [order, setOrder] = usePersistedState('xmTvOrder', 'random');
  const [camera, setCamera] = usePersistedState('xmTvCamera', 'mix');

  const [phase, setPhase] = useState({ kind: 'overview', id: null, style: null, endsAt: 0 });
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement));

  const movingRef = useRef(moving);
  movingRef.current = moving;
  const queueRef = useRef([]);
  const shownRef = useRef(0);
  const lastStyleRef = useRef(null);

  // the next vehicle: from the queue, refilled from the vehicles moving right now
  const nextId = useCallback(() => {
    const ids = new Set(movingRef.current.map((r) => r.device.id));
    queueRef.current = queueRef.current.filter((id) => ids.has(id));
    if (!queueRef.current.length) {
      const list = movingRef.current;
      if (order === 'fastest') {
        queueRef.current = [...list]
          .sort((a, b) => (b.position?.speed || 0) - (a.position?.speed || 0))
          .map((r) => r.device.id);
      } else if (order === 'name') {
        queueRef.current = [...list]
          .sort((a, b) => a.device.name.localeCompare(b.device.name))
          .map((r) => r.device.id);
      } else {
        queueRef.current = shuffle(list.map((r) => r.device.id));
      }
    }
    return queueRef.current.shift() || null;
  }, [order]);

  const pickStyle = useCallback(() => {
    if (camera !== 'mix') return camera;
    const keys = Object.keys(CAMERAS).filter((k) => k !== lastStyleRef.current);
    const style = keys[Math.floor(Math.random() * keys.length)];
    lastStyleRef.current = style;
    return style;
  }, [camera]);

  const showOverview = useCallback(() => {
    const upcoming = nextId();
    dispatch(devicesActions.selectId(null));
    const list = movingRef.current.map((r) => r.position).filter(Boolean);
    fitTo(list.length ? list : allPositions);
    setPhase({
      kind: 'overview',
      id: upcoming,
      style: null,
      endsAt: Date.now() + (upcoming ? OVERVIEW_MS : WAIT_MS),
    });
  }, [nextId, dispatch, allPositions]);

  const showCar = useCallback(
    (id) => {
      shownRef.current += 1;
      dispatch(devicesActions.selectId(id));
      setPhase({ kind: 'car', id, style: pickStyle(), endsAt: Date.now() + seconds * 1000 });
    },
    [dispatch, pickStyle, seconds],
  );

  const advance = useCallback(() => {
    if (phase.kind === 'overview' && phase.id) showCar(phase.id);
    else showOverview();
  }, [phase, showCar, showOverview]);

  // start: a short look at all moving vehicles, then the first one
  useEffect(() => {
    showOverview();
    let lock = null;
    navigator.wakeLock
      ?.request?.('screen')
      .then((l) => {
        lock = l;
      })
      .catch(() => {});
    return () => {
      lock?.release?.().catch(() => {});
      map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
    };
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, []);

  // the clock: moves on when the time of the current step is over (not while paused)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!paused && phase.endsAt && now >= phase.endsAt) advance();
  }, [now, paused, phase, advance]);

  // pause keeps the time that was left
  const pausedLeftRef = useRef(0);
  const togglePause = () => {
    if (paused) {
      setPhase((p) => ({ ...p, endsAt: Date.now() + pausedLeftRef.current }));
    } else {
      pausedLeftRef.current = Math.max(0, phase.endsAt - Date.now());
    }
    setPaused(!paused);
  };

  // the camera of this vehicle, after the live map has brought it to the middle; the drone turns
  // slowly around the vehicle
  useEffect(() => {
    if (phase.kind !== 'car' || !phase.style) return undefined;
    const style = CAMERAS[phase.style];
    const apply = () => {
      const course = positions[phase.id]?.course || 0;
      map.easeTo({
        zoom: style.zoom,
        pitch: style.pitch,
        bearing: style.heading ? course : map.getBearing(),
        duration: 1800,
      });
    };
    const first = setTimeout(apply, 1300);
    const again = setTimeout(apply, 5000);
    let spin = null;
    if (style.spin) {
      spin = setInterval(() => {
        if (!map.isMoving()) map.easeTo({ bearing: map.getBearing() + 12, duration: 2900 });
      }, 3000);
    }
    return () => {
      clearTimeout(first);
      clearTimeout(again);
      if (spin) clearInterval(spin);
    };
    // positions: only the course at the start of the step is used
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [phase.kind, phase.id, phase.style]);

  // leaving full screen with Esc ends TV Mode
  useEffect(() => {
    const onChange = () => {
      const on = Boolean(document.fullscreenElement);
      setFullscreen(on);
      if (!on) onStop();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [onStop]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.getElementById('xm-live-map')?.requestFullscreen?.();
  };

  const device = phase.id ? devices[phase.id] : null;
  const position = phase.id ? positions[phase.id] : null;
  const total = phase.kind === 'car' ? seconds * 1000 : phase.id ? OVERVIEW_MS : WAIT_MS;
  const left = paused ? pausedLeftRef.current : Math.max(0, phase.endsAt - now);
  const progress = Math.min(100, Math.max(0, 100 - (left / total) * 100));

  return (
    <div className={classes.card}>
      <div className={classes.head}>
        <span className={classes.badge}>
          <span className={classes.live} />
          TV
        </span>
        <span className={classes.count}>
          {`${moving.length} moving${phase.kind === 'car' && phase.style ? ` · ${CAMERAS[phase.style].label} view` : ''}`}
        </span>
        <Tooltip title={paused ? 'Play' : 'Pause'}>
          <IconButton className={classes.button} size="small" onClick={togglePause}>
            {paused ? <PlayArrowIcon /> : <PauseIcon />}
          </IconButton>
        </Tooltip>
        <Tooltip title="Next vehicle">
          <IconButton className={classes.button} size="small" onClick={advance}>
            <SkipNextIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title={fullscreen ? 'Exit full screen (ends TV Mode)' : 'Full screen'}>
          <IconButton className={classes.button} size="small" onClick={toggleFullscreen}>
            {fullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
          </IconButton>
        </Tooltip>
        <Tooltip title="Stop TV Mode">
          <IconButton className={classes.button} size="small" onClick={onStop}>
            <CloseIcon />
          </IconButton>
        </Tooltip>
      </div>

      {phase.kind === 'car' && device && (
        <>
          <Typography className={classes.name}>{device.name}</Typography>
          <div className={classes.facts}>
            <div>
              <div className={classes.big}>{`${kmh(position?.speed)} km/h`}</div>
              <div className={classes.small}>Speed</div>
            </div>
            <div>
              <div className={classes.big}>
                {`${((todayKm[phase.id]?.distance || 0) / 1000).toFixed(1)} km`}
              </div>
              <div className={classes.small}>Today</div>
            </div>
            <div>
              <div className={classes.big}>{`${shownRef.current}`}</div>
              <div className={classes.small}>Shown</div>
            </div>
          </div>
        </>
      )}
      {phase.kind === 'overview' && (
        <>
          <Typography className={classes.name}>
            {phase.id ? `Next: ${devices[phase.id]?.name || ''}` : 'No vehicle is moving'}
          </Typography>
          <Typography className={classes.sub}>
            {phase.id ? 'All moving vehicles' : 'Waiting for a vehicle to start moving…'}
          </Typography>
        </>
      )}

      <LinearProgress variant="determinate" value={progress} className={classes.progress} />

      <div className={classes.settings}>
        <Select size="small" value={seconds} onChange={(e) => setSeconds(e.target.value)}>
          <MenuItem value={60}>1 min each</MenuItem>
          <MenuItem value={90}>1.5 min each</MenuItem>
          <MenuItem value={120}>2 min each</MenuItem>
          <MenuItem value={30}>30 s each</MenuItem>
        </Select>
        <Select size="small" value={order} onChange={(e) => setOrder(e.target.value)}>
          <MenuItem value="random">Random order</MenuItem>
          <MenuItem value="fastest">Fastest first</MenuItem>
          <MenuItem value="name">By name</MenuItem>
        </Select>
        <Select size="small" value={camera} onChange={(e) => setCamera(e.target.value)}>
          <MenuItem value="mix">Mixed views</MenuItem>
          {Object.entries(CAMERAS).map(([key, c]) => (
            <MenuItem key={key} value={key}>
              {`${c.label} view`}
            </MenuItem>
          ))}
        </Select>
      </div>
    </div>
  );
};

export default TvMode;
