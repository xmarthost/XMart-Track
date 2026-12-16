import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import * as maplibregl from 'maplibre-gl';
import { IconButton, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { map } from '../map/core/MapView';
import { toMapCoordinates } from '../map/core/mapUtil';
import { devicesActions } from '../store';
import { kmh } from './format';

// TV Mode, all automatic. Each moving vehicle is shown twice: first on the normal live page (list,
// map and details of the vehicle), then on the map alone over the whole screen with a cinema camera
// (street, city, 3D chase or drone, chosen at random). Then the map zooms out to all moving vehicles,
// names the next one, and the next vehicle starts. The browser goes full screen once, at the start;
// the page / map-only switch happens inside it (a browser allows full screen only after a click).

const OVERVIEW_MS = 6000;
const WAIT_MS = 15000;

const CAMERAS = {
  street: { label: 'Street', zoom: 17, pitch: 0 },
  city: { label: 'City', zoom: 14.6, pitch: 0 },
  chase: { label: '3D Chase', zoom: 16.4, pitch: 50, heading: true },
  drone: { label: 'Drone', zoom: 15.4, pitch: 55, spin: true },
};

// time per view: a minute, shorter when many vehicles move so that every one gets its turn
const stepMs = (count) => (count > 10 ? 40000 : count > 5 ? 50000 : 60000);

const useStyles = makeStyles()((theme) => ({
  card: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    zIndex: 6,
    width: 380,
    maxWidth: 'calc(100% - 32px)',
    padding: theme.spacing(1.5, 2),
    borderRadius: 16,
    color: '#fff',
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
  },
  // the live page: a small player, the page itself stays in view
  compact: {
    width: 230,
    bottom: 40,
    padding: theme.spacing(0.75, 1.25),
    borderRadius: 12,
  },
  compactHead: { gap: 4 },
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
    animation: 'xmTvBlink 1.2s steps(2) infinite',
    '@keyframes xmTvBlink': { '50%': { opacity: 0.2 } },
  },
  count: {
    fontSize: '0.78rem',
    opacity: 0.8,
    flex: 1,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  button: { color: '#fff', padding: 5 },
  name: {
    fontSize: '1.6rem',
    fontWeight: 800,
    lineHeight: 1.15,
    marginTop: theme.spacing(0.75),
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  nameSmall: { fontSize: '0.9rem', marginTop: 2 },
  sub: { fontSize: '0.85rem', opacity: 0.75 },
  facts: { display: 'flex', gap: theme.spacing(3), marginTop: theme.spacing(1) },
  big: { fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.1 },
  small: { fontSize: '0.7rem', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.06em' },
  track: {
    marginTop: theme.spacing(1),
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  // the bar is drawn by the browser (one CSS animation per step), not re-rendered every tick
  bar: {
    height: '100%',
    width: '100%',
    backgroundColor: '#2DD4BF',
    transformOrigin: 'left',
    animationName: 'xmTvBar',
    animationTimingFunction: 'linear',
    animationFillMode: 'forwards',
    '@keyframes xmTvBar': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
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
  map.fitBounds(bounds, { padding: 90, maxZoom: 13, pitch: 0, bearing: 0, duration: 2000 });
};

// the bar of one step: its start is fixed when the step begins (later re-renders, e.g. on each new
// position, must not move it), so it is full exactly when the next view comes
const Progress = ({ className, ms, at, paused }) => {
  const [delay] = useState(() => at - Date.now());
  return (
    <div
      className={className}
      style={{
        animationDuration: `${ms}ms`,
        animationDelay: `${delay}ms`,
        animationPlayState: paused ? 'paused' : 'running',
      }}
    />
  );
};

const TvMode = ({ moving, allPositions, positions, devices, todayKm, onStop, setView }) => {
  const { classes, cx } = useStyles();
  const dispatch = useDispatch();

  const [phase, setPhase] = useState({ kind: 'overview', id: null, style: null, ms: 0, at: 0 });
  const [paused, setPaused] = useState(false);

  const movingRef = useRef(moving);
  movingRef.current = moving;
  const queueRef = useRef([]);
  const shownRef = useRef(0);
  const lastStyleRef = useRef(null);
  const timerRef = useRef(null);
  const leftRef = useRef(0);

  // the next vehicle: from the queue, refilled (random order) from the vehicles moving right now
  const nextId = useCallback(() => {
    const ids = new Set(movingRef.current.map((r) => r.device.id));
    queueRef.current = queueRef.current.filter((id) => ids.has(id));
    if (!queueRef.current.length) {
      queueRef.current = shuffle([...ids]);
    }
    return queueRef.current.shift() || null;
  }, []);

  const pickStyle = () => {
    const keys = Object.keys(CAMERAS).filter((k) => k !== lastStyleRef.current);
    const style = keys[Math.floor(Math.random() * keys.length)];
    lastStyleRef.current = style;
    return style;
  };

  // one step after the other: overview -> page -> map -> overview (next vehicle) ...
  const go = useCallback(
    (from) => {
      const count = movingRef.current.length;
      if (from.kind === 'overview' && from.id) {
        shownRef.current += 1;
        setView('page');
        dispatch(devicesActions.selectId(from.id));
        setPhase({ kind: 'page', id: from.id, style: null, ms: stepMs(count), at: Date.now() });
      } else if (from.kind === 'page' && devices[from.id]) {
        setView('map');
        setPhase({
          kind: 'map',
          id: from.id,
          style: pickStyle(),
          ms: stepMs(count),
          at: Date.now(),
        });
      } else {
        const upcoming = nextId();
        setView('map');
        dispatch(devicesActions.selectId(null));
        const list = movingRef.current.map((r) => r.position).filter(Boolean);
        // after the map has grown to the whole screen
        setTimeout(() => fitTo(list.length ? list : allPositions), 150);
        setPhase({
          kind: 'overview',
          id: upcoming,
          style: null,
          ms: upcoming ? OVERVIEW_MS : WAIT_MS,
          at: Date.now(),
        });
      }
    },

    [dispatch, nextId, setView, allPositions, devices],
  );
  const goRef = useRef(go);
  goRef.current = go;

  // one timer per step (no ticking clock: lighter while the screen is cast)
  useEffect(() => {
    if (paused || !phase.ms) return undefined;
    const left = Math.max(0, phase.at + phase.ms - Date.now());
    timerRef.current = setTimeout(() => goRef.current(phase), left);
    return () => clearTimeout(timerRef.current);
  }, [phase, paused]);

  // start; lighter map drawing while TV Mode runs (fewer pixels to draw and to send to the TV)
  useEffect(() => {
    const ratio = window.devicePixelRatio || 1;
    if (ratio > 1.25) map.setPixelRatio(1.25);
    goRef.current({ kind: 'start' });
    let lock = null;
    navigator.wakeLock
      ?.request?.('screen')
      .then((l) => {
        lock = l;
      })
      .catch(() => {});
    return () => {
      lock?.release?.().catch(() => {});
      map.setPixelRatio(ratio);
      setView(null);
      map.easeTo({ pitch: 0, bearing: 0, duration: 600 });
    };
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, []);

  const togglePause = () => {
    if (paused) {
      setPhase((p) => ({ ...p, at: Date.now() - (p.ms - leftRef.current) }));
    } else {
      leftRef.current = Math.max(0, phase.at + phase.ms - Date.now());
    }
    setPaused(!paused);
  };

  // the cinema camera of the map-only view, after the map has grown and found the vehicle; the
  // drone turns slowly around it in long, smooth moves
  useEffect(() => {
    if (phase.kind !== 'map' || !phase.style) return undefined;
    const style = CAMERAS[phase.style];
    const apply = () => {
      const course = positions[phase.id]?.course || 0;
      map.easeTo({
        zoom: style.zoom,
        pitch: style.pitch,
        bearing: style.heading ? course : map.getBearing(),
        duration: 2000,
      });
    };
    const first = setTimeout(apply, 600);
    let spin = null;
    if (style.spin) {
      spin = setInterval(() => {
        if (!map.isMoving()) map.easeTo({ bearing: map.getBearing() + 25, duration: 7800 });
      }, 8000);
    }
    return () => {
      clearTimeout(first);
      if (spin) clearInterval(spin);
    };
    // positions: only the course at the start of the step is used
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [phase.kind, phase.id, phase.style]);

  // back on the page the map is flat again
  useEffect(() => {
    if (phase.kind === 'page') map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
  }, [phase.kind, phase.id]);

  const device = phase.id ? devices[phase.id] : null;
  const position = phase.id ? positions[phase.id] : null;
  const pageView = phase.kind === 'page';
  const viewName =
    phase.kind === 'map'
      ? `${CAMERAS[phase.style].label} view`
      : pageView
        ? 'Live page'
        : 'Overview';

  return (
    <div className={cx(classes.card, pageView && classes.compact)}>
      <div className={cx(classes.head, pageView && classes.compactHead)}>
        <span className={classes.badge}>
          <span className={classes.live} />
          TV
        </span>
        <span className={classes.count} style={pageView ? { display: 'none' } : undefined}>
          {`${moving.length} moving · ${viewName}`}
        </span>
        {pageView && <span style={{ flex: 1 }} />}
        <Tooltip title={paused ? 'Play' : 'Pause'}>
          <IconButton className={classes.button} size="small" onClick={togglePause}>
            {paused ? (
              <PlayArrowIcon fontSize={pageView ? 'small' : 'medium'} />
            ) : (
              <PauseIcon fontSize={pageView ? 'small' : 'medium'} />
            )}
          </IconButton>
        </Tooltip>
        <Tooltip title="Next">
          <IconButton className={classes.button} size="small" onClick={() => go(phase)}>
            <SkipNextIcon fontSize={pageView ? 'small' : 'medium'} />
          </IconButton>
        </Tooltip>
        <Tooltip title="Stop TV Mode (Esc)">
          <IconButton className={classes.button} size="small" onClick={onStop}>
            <CloseIcon fontSize={pageView ? 'small' : 'medium'} />
          </IconButton>
        </Tooltip>
      </div>

      {phase.kind !== 'overview' && device && (
        <>
          <Typography className={cx(classes.name, pageView && classes.nameSmall)}>
            {device.name}
          </Typography>
          {!pageView && (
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
          )}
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

      <div className={classes.track}>
        <Progress
          key={`${phase.kind}:${phase.id}:${phase.at}`}
          className={classes.bar}
          ms={phase.ms}
          at={phase.at}
          paused={paused}
        />
      </div>
    </div>
  );
};

export default TvMode;
