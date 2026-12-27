import { useEffect, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';
import * as Location from 'expo-location';
import { useApp } from '../state/AppState';
import { logInfo } from '../state/log';
import { ensureRoadCars, loadDriverMode, loadRoadCars, onRoadChange, roadApi } from '../api/road';

const SEND_EVERY_MS = 2000;

// Mounted once in the root layout, draws nothing.
// 1. After login: writes this phone's default "I drive this car" choice (road-cars.json) if there is none yet.
// 2. Driver mode: while the app is on the screen, the switch is on and exactly one car is ticked under
//    "I drive this car", this phone's GPS goes to the server (at most every 2 s) so road alerts are on time.
export default function RoadDriver() {
  const { user, devices } = useApp();
  const [active, setActive] = useState(RNAppState.currentState === 'active');
  const [setup, setSetup] = useState({ on: false, deviceId: null });
  const count = Object.keys(devices || {}).length;

  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!user?.id || !count) return undefined;
    let alive = true;
    const read = async () => {
      await ensureRoadCars(user.id, Object.keys(devices).map(Number)).catch(() => null);
      const [on, ids] = await Promise.all([loadDriverMode(), loadRoadCars(user.id)]);
      if (alive) setSetup({ on, deviceId: on && ids?.length === 1 ? ids[0] : null });
    };
    read();
    const stop = onRoadChange(read);
    return () => {
      alive = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, count]);

  const last = useRef(0);
  const sending = useRef(false);
  useEffect(() => {
    const deviceId = setup.deviceId;
    if (!active || !setup.on || deviceId == null) return undefined;
    let watch = null;
    let stopped = false;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted' || stopped) return;
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
          (location) => {
            const now = Date.now();
            if (sending.current || now - last.current < SEND_EVERY_MS) return;
            last.current = now;
            sending.current = true;
            const c = location.coords;
            roadApi
              .position({
                deviceId,
                latitude: c.latitude,
                longitude: c.longitude,
                speed: c.speed != null && c.speed >= 0 ? Math.round(c.speed * 3.6 * 10) / 10 : 0,
                course: c.heading != null && c.heading >= 0 ? c.heading : -1,
                accuracy: c.accuracy ?? 0,
                time: location.timestamp || now,
              })
              .catch(() => {})
              .finally(() => {
                sending.current = false;
              });
          },
        );
        if (stopped) sub.remove();
        else watch = sub;
        logInfo('road', `driver mode on for vehicle ${deviceId}`);
      } catch (error) {
        logInfo('road', `driver mode GPS not available: ${error?.message || error}`);
      }
    })();
    return () => {
      stopped = true;
      watch?.remove();
    };
  }, [active, setup.on, setup.deviceId]);

  return null;
}
