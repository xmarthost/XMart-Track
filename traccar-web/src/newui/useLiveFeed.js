import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { devicesActions, sessionActions } from '../store';

const INTERVAL_MS = 10000;

// Live data comes over the websocket, but the websocket only carries the user's own vehicles and
// can stall. Like the classic design and the mobile app, positions are read again every 10 seconds;
// the vehicles of a dealer's customers (shown through the customer selector) come from the dealer
// fleet list in one request, so they move on the map too.
const useLiveFeed = () => {
  const dispatch = useDispatch();
  const portalKey = useSelector((state) => Object.keys(state.devices.portal || {}).join(','));

  useEffect(() => {
    let stopped = false;
    let controller = null;
    const portal = new Set(portalKey.split(',').filter(Boolean).map(Number));

    const load = async () => {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const own = fetch('api/positions', { signal }).then((r) => (r.ok ? r.json() : null));
        const fleet = portal.size
          ? fetch('api/xmart/dealer/fleet', { signal }).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null);
        const [positions, fleetData] = await Promise.all([own, fleet]);
        if (stopped) return;
        if (positions) dispatch(sessionActions.updatePositions(positions));
        if (fleetData) {
          const devices = fleetData.devices.filter((d) => portal.has(d.id));
          if (devices.length) dispatch(devicesActions.update(devices));
          const fleetPositions = fleetData.positions.filter((p) => portal.has(p.deviceId));
          if (fleetPositions.length) dispatch(sessionActions.updatePositions(fleetPositions));
        }
      } catch {
        // next round
      }
    };

    load();
    const timer = setInterval(load, INTERVAL_MS);
    const onVisible = () => !document.hidden && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [portalKey, dispatch]);
};

export default useLiveFeed;
