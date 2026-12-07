import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api/server';
import { useApp } from '../state/AppState';
import { colors, getState } from '../state/status';
import { vehicleIcon } from '../state/vehicleLook';
import TrackMap from '../map/TrackMap';
import VehicleSheet from '../components/VehicleSheet';
import { moveInfo } from '../map/smoothMotion';

// A dealer's or customer's vehicle opened from the dealer / admin portal. It is not on this account,
// so it never shows in Monitor; this screen loads it and refreshes its position every 10 seconds.
export default function PortalVehicle() {
  const { id } = useLocalSearchParams();
  const deviceId = Number(id);
  const { viewDevice } = useApp();
  const insets = useSafeAreaInsets();
  const [device, setDevice] = useState(null);
  const [position, setPosition] = useState(null);
  const [error, setError] = useState(null);
  const cameraRef = useRef(null);
  const centered = useRef(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [list, positions] = await Promise.all([api(`api/devices?id=${deviceId}`), api(`api/positions?deviceId=${deviceId}`)]);
        if (!alive) return;
        const d = list[0];
        if (!d) throw new Error('This vehicle could not be opened.');
        const p = positions[0] || null;
        setDevice(d);
        setPosition(p);
        viewDevice(d, p);
        setError(null);
        if (p) {
          cameraRef.current?.easeTo({
            center: [p.longitude, p.latitude],
            zoom: centered.current ? undefined : 16,
            duration: !centered.current ? 600 : moveInfo(deviceId, p.latitude, p.longitude).jump ? 0 : moveInfo(deviceId, p.latitude, p.longitude).duration,
            easing: 'linear',
          });
          centered.current = true;
        }
      } catch (e) {
        if (alive) setError(String(e.message || e));
      }
    };
    load();
    const timer = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [deviceId, viewDevice]);

  if (!device) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        {error ? <Text style={{ color: colors.offline, padding: 24, textAlign: 'center' }}>{error}</Text> : <ActivityIndicator color={colors.teal} size="large" />}
      </View>
    );
  }
  const state = getState(device, position);
  const look = vehicleIcon(device, state);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: device.name }} />
      <TrackMap
        ref={cameraRef}
        style={{ flex: 1 }}
        initialViewState={position ? { center: [position.longitude, position.latitude], zoom: 16 } : { center: [69.3451, 30.3753], zoom: 4.5 }}
        cars={position ? [{ id: device.id, latitude: position.latitude, longitude: position.longitude, course: position.course, speed: position.speed, state, icon: look.key, opacity: look.opacity }] : []}
      />
      <VehicleSheet device={device} position={position} variant="compact" bottomOffset={insets.bottom} onClose={() => router.back()} />
    </View>
  );
}
