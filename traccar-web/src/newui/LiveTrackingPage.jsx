import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import * as maplibregl from 'maplibre-gl';
import { IconButton, Tooltip } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import MapView, { map } from '../map/core/MapView';
import MapGeofence from '../map/MapGeofence';
import PoiMap from '../map/main/PoiMap';
import MapOverlay from '../map/overlay/MapOverlay';
import MapScale from '../map/MapScale';
import MapGeocoder from '../map/control/MapGeocoder';
import MapDefaultCamera from '../map/main/MapDefaultCamera';
import { toMapCoordinates } from '../map/core/mapUtil';
import QuickAddDeviceDialog from '../common/components/xmart/QuickAddDeviceDialog';
import { useDeviceReadonly } from '../common/util/permissions';
import usePersistedState from '../common/util/usePersistedState';
import { useAsyncTask } from '../reactHelper';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { devicesActions } from '../store';
import VehicleList from './VehicleList';
import DetailsPanel from './DetailsPanel';
import VideoPanel from './VideoPanel';
import { MapToolbar, StatusBox } from './MapOverlays';
import { LiveCamera, LiveMarkers } from './LiveMapLayers';
import TvMode from './TvMode';
import useGlide from './useGlide';
import useMapResize from './useMapResize';
import { prefetchToday } from './playbackData';
import useTodayKm from './useTodayKm';
import { liveStatus } from './liveState';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    display: 'flex',
    minHeight: 0,
  },
  main: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  map: {
    position: 'relative',
    flex: 1,
    minHeight: 0,
  },
  // TV Mode, map alone: over the whole (full screen) page
  tvMap: {
    position: 'fixed',
    inset: 0,
    zIndex: 1250,
  },
  open: {
    position: 'absolute',
    top: 12,
    left: 196,
    zIndex: 5,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 4px 12px rgba(15,23,42,0.15)',
    '&:hover': { backgroundColor: theme.palette.background.paper },
  },
}));

const matches = (device, keyword) => {
  if (!keyword) return true;
  const lower = keyword.toLowerCase();
  return [device.name, device.uniqueId, device.phone, device.model, device.contact].some(
    (s) => s && String(s).toLowerCase().includes(lower),
  );
};

const LiveTrackingPage = () => {
  const { classes, cx } = useStyles();
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const deviceReadonly = useDeviceReadonly();

  const devices = useSelector((state) => state.devices.items);
  const devicesLoaded = useSelector((state) => state.devices.loaded);
  const positions = useSelector((state) => state.session.positions);
  const customer = useSelector((state) => state.devices.customer);
  const selectedId = useSelector((state) => state.devices.selectedId);

  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = usePersistedState('xmNewStatus', 'all');
  const [sort, setSort] = usePersistedState('xmNewSort', '');
  const [hidden, setHidden] = usePersistedState('xmHiddenOnMap', []);
  const [labels, setLabels] = usePersistedState('xmNewLabels', true);
  const [cluster, setCluster] = usePersistedState('xmNewCluster', true);
  const [follow, setFollow] = useState(true);
  const [listOpen, setListOpen] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [videoId, setVideoId] = useState(null);
  const [tv, setTv] = useState(false);
  const [, setNow] = useState(0);

  // fresh vehicle list on open (like the classic Monitor)
  useAsyncTask(
    async ({ signal }) => {
      const response = await fetchOrThrow('api/devices', { signal });
      dispatch(devicesActions.refresh(await response.json()));
    },
    [dispatch],
  );

  // open a shared or refreshed link on the same vehicle (?device=ID)
  useEffect(() => {
    const id = Number(searchParams.get('device'));
    if (devicesLoaded && id && devices[id]) dispatch(devicesActions.selectId(id));
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [devicesLoaded]);

  useEffect(() => {
    if (searchParams.get('add')) setAddOpen(true);
  }, [searchParams]);

  // states change with time (moving -> stopped after a while): recount every 15 s
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const scoped = useMemo(() => {
    const ids = customer ? new Set(customer.deviceIds) : null;
    return Object.values(devices)
      .filter((d) => !ids || ids.has(d.id))
      .map((device) => ({ device, status: liveStatus(device, positions[device.id]) }));
  }, [devices, positions, customer]);

  const counts = useMemo(() => {
    const result = { all: 0 };
    scoped
      .filter((r) => matches(r.device, keyword))
      .forEach((r) => {
        result.all += 1;
        result[r.status] = (result[r.status] || 0) + 1;
      });
    return result;
  }, [scoped, keyword]);

  const rows = useMemo(() => {
    const list = scoped.filter(
      (r) => matches(r.device, keyword) && (status === 'all' || r.status === status),
    );
    const time = (r) =>
      new Date(positions[r.device.id]?.fixTime || r.device.lastUpdate || 0).getTime();
    if (sort === 'name') list.sort((a, b) => a.device.name.localeCompare(b.device.name));
    else if (sort === 'update') list.sort((a, b) => time(b) - time(a));
    else if (sort === 'speed')
      list.sort(
        (a, b) => (positions[b.device.id]?.speed || 0) - (positions[a.device.id]?.speed || 0),
      );
    else {
      const order = { moving: 0, idle: 1, static: 2, offline: 3, expired: 4, inactive: 5 };
      list.sort(
        (a, b) => order[a.status] - order[b.status] || a.device.name.localeCompare(b.device.name),
      );
    }
    return list;
  }, [scoped, keyword, status, sort, positions]);

  const todayKm = useTodayKm(useMemo(() => scoped.map((r) => r.device.id), [scoped]));

  const mapPositions = useMemo(() => {
    const ids = new Set(rows.map((r) => r.device.id));
    if (selectedId) ids.add(selectedId);
    return Object.values(positions).filter(
      (p) => ids.has(p.deviceId) && (!hidden.includes(p.deviceId) || p.deviceId === selectedId),
    );
  }, [rows, positions, hidden, selectedId]);

  // choosing a vehicle turns "follow" back on
  const selectTime = useSelector((state) => state.devices.selectTime);
  useEffect(() => {
    if (selectedId) setFollow(true);
  }, [selectedId, selectTime]);

  // today's playback of the chosen vehicle is loaded in the background, so Playback opens at once
  useEffect(() => {
    if (!selectedId) return undefined;
    const timer = setTimeout(() => prefetchToday(selectedId), 1500);
    return () => clearTimeout(timer);
  }, [selectedId]);

  const shown = useGlide(mapPositions);
  useMapResize('xm-live-map');
  const selectedShown = shown.find((p) => p.deviceId === selectedId) || null;
  const selectedPosition = selectedId ? positions[selectedId] : null;

  const fitAll = useCallback(() => {
    const coords = shown.map((p) => toMapCoordinates(p.longitude, p.latitude));
    if (!coords.length) return;
    const bounds = coords.reduce(
      (b, c) => b.extend(c),
      new maplibregl.LngLatBounds(coords[0], coords[0]),
    );
    map.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 600 });
    dispatch(devicesActions.selectId(null));
  }, [shown, dispatch]);

  const fullscreen = () => {
    const element = document.getElementById('xm-live-map');
    if (document.fullscreenElement) document.exitFullscreen();
    else element?.requestFullscreen?.();
  };

  // TV Mode: the whole website goes full screen once (a browser allows it only after a click); the
  // switch between the live page and the map alone happens inside, so it never asks again. The list
  // shows the moving vehicles while it runs; Esc (leaving full screen) ends it.
  const [tvView, setTvView] = useState(null);
  const statusBeforeTv = useRef(null);
  const startTv = () => {
    document.documentElement.requestFullscreen?.()?.catch?.(() => {});
    statusBeforeTv.current = status;
    setStatus('moving');
    setListOpen(true);
    setTv(true);
  };
  const stopTv = useCallback(() => {
    setTv(false);
    setTvView(null);
    if (statusBeforeTv.current) setStatus(statusBeforeTv.current);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [setStatus]);
  // the page content has a transform (it keeps fixed panels inside it); for the map alone it is
  // lifted, so the map covers the whole screen, and put back afterwards
  useEffect(() => {
    if (tvView !== 'map') return undefined;
    const changed = [];
    let element = document.getElementById('xm-live-map')?.parentElement;
    while (element && element !== document.body) {
      if (getComputedStyle(element).transform !== 'none') {
        changed.push([element, element.style.transform]);
        element.style.transform = 'none';
      }
      element = element.parentElement;
    }
    return () =>
      changed.forEach(([el, value]) => {
        el.style.transform = value;
      });
  }, [tvView]);
  useEffect(() => {
    if (!tv) return undefined;
    const onChange = () => {
      if (!document.fullscreenElement) stopTv();
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [tv, stopTv]);
  const movingRows = useMemo(
    () =>
      scoped
        .filter((r) => r.status === 'moving' && positions[r.device.id])
        .map((r) => ({ device: r.device, position: positions[r.device.id] })),
    [scoped, positions],
  );

  return (
    <div className={classes.root}>
      {listOpen && (
        <VehicleList
          rows={rows}
          keyword={keyword}
          setKeyword={setKeyword}
          sort={sort}
          setSort={setSort}
          todayKm={todayKm}
          hidden={hidden}
          setHidden={setHidden}
          onAdd={deviceReadonly ? null : () => setAddOpen(true)}
          onClose={() => setListOpen(false)}
        />
      )}
      <div className={classes.main}>
        <div className={cx(classes.map, tvView === 'map' && classes.tvMap)} id="xm-live-map">
          <MapView>
            <MapOverlay />
            <MapGeofence />
            <PoiMap />
            <LiveMarkers positions={shown} labels={labels} cluster={cluster} />
            <MapDefaultCamera filteredPositions={mapPositions} />
            <LiveCamera position={selectedShown} follow={follow} setFollow={setFollow} />
          </MapView>
          <MapScale />
          <MapGeocoder />
          {tvView !== 'map' && <StatusBox counts={counts} value={status} onChange={setStatus} />}
          {!listOpen && !tv && (
            <Tooltip title="Show the vehicle list">
              <IconButton className={classes.open} onClick={() => setListOpen(true)}>
                <ChevronRightIcon />
              </IconButton>
            </Tooltip>
          )}
          {tv && (
            <TvMode
              moving={movingRows}
              allPositions={Object.values(positions)}
              positions={positions}
              devices={devices}
              todayKm={todayKm}
              onStop={stopTv}
              setView={setTvView}
            />
          )}
          {!tv && (
            <MapToolbar
              onCenter={fitAll}
              onZoomIn={() => map.zoomIn()}
              onZoomOut={() => map.zoomOut()}
              labels={labels}
              setLabels={setLabels}
              cluster={cluster}
              setCluster={setCluster}
              follow={follow}
              setFollow={setFollow}
              onFullscreen={fullscreen}
              onTv={startTv}
            />
          )}
        </div>
        {selectedId && devices[selectedId] && (
          <DetailsPanel
            deviceId={selectedId}
            position={selectedPosition}
            today={todayKm[selectedId]}
            onClose={() => dispatch(devicesActions.selectId(null))}
            onVideo={() => {
              setVideoId(selectedId);
              setListOpen(false);
            }}
          />
        )}
      </div>
      {videoId && !tv && (
        <VideoPanel key={videoId} deviceId={videoId} onClose={() => setVideoId(null)} />
      )}
      <QuickAddDeviceDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  );
};

export default LiveTrackingPage;
