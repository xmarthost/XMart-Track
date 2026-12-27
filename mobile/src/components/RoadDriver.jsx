import { useEffect, useRef, useState } from 'react';
import { AppState as RNAppState } from 'react-native';
import * as Location from 'expo-location';
import { useApp } from '../state/AppState';
import { logInfo } from '../state/log';
import { loadDriverMode, onRoadChange, roadApi } from '../api/road';
import { loadVoiceCars } from '../state/snapshot';

const SEND_EVERY_MS = 2000;
let warned = false;

// Mounted once in the root layout, draws nothing.
// Driver mode: while the app is on the screen, the switch is on and this phone follows exactly one car (Voice alerts
// -> My vehicles, or the account has one car), this phone's GPS goes to the server (at most every 2 s) so road
// alerts are on time.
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
      const [on, chosen] = await Promise.all([loadDriverMode(), loadVoiceCars(user.id).catch(() => null)]);
      const all = Object.keys(devices || {}).map(Number);
      const ids = Array.isArray(chosen) && chosen.length ? chosen.map(Number) : all;
      if (alive) setSetup({ on, deviceId: on && ids.length === 1 ? ids[0] : null });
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
        // only CHECK here: asking opens Android's permission window, the app goes to the background and back, this
        // effect runs again and asks again - an endless loop (navigation bar blinking, app reloading). The
        // permission is asked once, when the administrator switches driver mode on (Voice Alerts).
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission.status !== 'granted' || stopped) {
          if (!warned) logInfo('road', 'driver mode: no location permission, GPS not used');
          warned = true;
          return;
        }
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
