import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors, getState } from '../state/status';
import {
  DAYS,
  buildCalendar,
  defaultSchedule,
  describeSchedule,
  isExpired,
  toBase64,
} from '../state/geofenceSchedule';
import TrackMap from '../map/TrackMap';
import { Button, Card, Chips, Empty, Field, SwitchRow, ui, useContentStyle } from '../components/ui';
import { vehicleIcon } from '../state/vehicleLook';
import { rightsOf } from '../state/role';
import PlaceSearch from '../components/PlaceSearch';

const RED = '#DC2626';
const radii = [100, 200, 500, 1000, 3000].map((r) => ({ value: r, label: r < 1000 ? `${r} m` : `${r / 1000} km` }));
const modes = [
  { value: 'always', label: 'Always' },
  { value: 'once', label: 'One time' },
  { value: 'daily', label: 'Daily' },
  { value: 'days', label: 'Chosen days' },
];
const WHATSAPP = 'xmwhatsapp';
const PUSH = 'firebase';

// Traccar areas are WKT with "lat lon" order: CIRCLE (lat lon, r) or POLYGON ((lat lon, ...)).
function parseArea(area) {
  const circle = /CIRCLE\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*,\s*([\d.]+)\s*\)/i.exec(area || '');
  if (circle) {
    const [lat, lon, radius] = circle.slice(1).map(Number);
    return { type: 'circle', center: [lon, lat], radius };
  }
  const polygon = /POLYGON\s*\(\(\s*([^)]+)\)\)/i.exec(area || '');
  if (polygon) {
    const points = polygon[1].split(',').map((pair) => {
      const [lat, lon] = pair.trim().split(/\s+/).map(Number);
      return [lon, lat];
    });
    const last = points[points.length - 1];
    if (points.length > 3 && last[0] === points[0][0] && last[1] === points[0][1]) points.pop();
    return { type: 'polygon', points };
  }
  return null;
}

const circleRing = ([lon, lat], radius) => {
  const ring = [];
  for (let i = 0; i <= 64; i += 1) {
    const angle = (i / 64) * 2 * Math.PI;
    ring.push([
      lon + (radius / (111320 * Math.cos((lat * Math.PI) / 180))) * Math.sin(angle),
      lat + (radius / 111320) * Math.cos(angle),
    ]);
  }
  return ring;
};

const shapeRing = (shape) => {
  if (!shape) return null;
  if (shape.type === 'circle') return shape.center ? circleRing(shape.center, shape.radius) : null;
  return shape.points.length >= 3 ? [...shape.points, shape.points[0]] : null;
};

const toWkt = (shape) =>
  shape.type === 'circle'
    ? `CIRCLE (${shape.center[1].toFixed(6)} ${shape.center[0].toFixed(6)}, ${Math.round(shape.radius)})`
    : `POLYGON ((${[...shape.points, shape.points[0]].map(([lon, lat]) => `${lat.toFixed(6)} ${lon.toFixed(6)}`).join(', ')}))`;

// MapLibre zoom: the world is 512 px wide at zoom 0
const metersPerPixel = (lat, zoom) => (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
const zoomForRadius = (lat, radius, circlePx) =>
  Math.log2((40075016.686 * Math.cos((lat * Math.PI) / 180) * (circlePx / 2)) / (512 * radius));
const radiusText = (r) => (r < 1000 ? `${Math.round(r)} m` : `${(r / 1000).toFixed(r < 10000 ? 2 : 1)} km`);

const bounds = (points) => {
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
};

const scheduleOf = (g) => {
  try {
    return g.attributes?.xmSchedule ? JSON.parse(g.attributes.xmSchedule) : null;
  } catch {
    return null;
  }
};

export default function Geofences() {
  const contentStyle = useContentStyle();
  const insets = useSafeAreaInsets();
  const { devices, positions, selectedId, user } = useApp();
  const rights = rightsOf(user);
  const canCut = rights.commands && rights.fuelCut;
  const params = useLocalSearchParams();
  const cameraRef = useRef(null);
  const [geofences, setGeofences] = useState([]);
  const [links, setLinks] = useState({}); // geofenceId -> [deviceId]
  const [choosingType, setChoosingType] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [alerts, setAlerts] = useState({ enter: false, exit: false });
  const [notifications, setNotifications] = useState([]);
  const [notificators, setNotificators] = useState([]);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  // the circle geofence is a fixed ring in the middle of the map: pan and zoom the map under it
  const circlePx = Math.round(Math.min(mapSize.width, mapSize.height) * 0.7);

  const preferredDevice = Number(params.deviceId) || selectedId || Number(Object.keys(positions)[0]) || null;
  const deviceList = Object.values(devices).sort((a, b) => a.name.localeCompare(b.name));

  // reload only when the list of vehicles changes (not on every live position refresh)
  const deviceKey = Object.keys(devices).sort().join(',');
  const load = useCallback(async () => {
    try {
      const [items, notificationItems, notificatorItems] = await Promise.all([
        api('api/geofences'),
        api('api/notifications'),
        api('api/notifications/notificators'),
      ]);
      setGeofences(items);
      setNotifications(notificationItems);
      setNotificators(notificatorItems.map((n) => n.type));
      setAlerts({
        enter: notificationItems.some((n) => n.type === 'geofenceEnter'),
        exit: notificationItems.some((n) => n.type === 'geofenceExit'),
      });
      const map = {};
      await Promise.all(
        deviceKey.split(',').filter(Boolean).map(async (id) => {
          const linked = await api(`api/geofences?deviceId=${id}`).catch(() => []);
          linked.forEach((g) => {
            map[g.id] = [...(map[g.id] || []), Number(id)];
          });
        }),
      );
      setLinks(map);
    } catch (error) {
      Alert.alert('Geofences', String(error.message || error));
    }
  }, [deviceKey]);

  useEffect(() => {
    load();
  }, [load]);

  const start = positions[preferredDevice] || Object.values(positions)[0];
  const cars = Object.values(devices)
    .filter((d) => positions[d.id])
    .map((d) => ({
      id: d.id,
      latitude: positions[d.id].latitude,
      longitude: positions[d.id].longitude,
      course: positions[d.id].course,
      state: getState(d, positions[d.id]),
      icon: vehicleIcon(d, getState(d, positions[d.id])).key,
    }));

  const saved = useMemo(
    () => ({
      type: 'FeatureCollection',
      features: geofences
        .filter((g) => !draft || g.id !== draft.id)
        .map((g) => ({ g, ring: shapeRing(parseArea(g.area)) }))
        .filter((it) => it.ring)
        .map(({ g, ring }) => ({
          type: 'Feature',
          properties: { id: g.id, paused: g.attributes?.xmPaused ? 1 : 0 },
          geometry: { type: 'Polygon', coordinates: [ring] },
        })),
    }),
    [geofences, draft],
  );

  const draftRing = draft && draft.shape.type === 'polygon' ? shapeRing(draft.shape) : null;
  const draftShape = {
    type: 'FeatureCollection',
    features: draftRing ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [draftRing] } }] : [],
  };
  const draftPoints = {
    type: 'FeatureCollection',
    features: draft && draft.shape.type === 'polygon'
      ? draft.shape.points.map((p, i) => ({
          type: 'Feature',
          properties: { i },
          geometry: { type: 'Point', coordinates: p },
        }))
      : [],
  };

  const fit = (points) => {
    if (points?.length) {
      cameraRef.current?.fitBounds(bounds(points), { padding: { top: 50, right: 50, bottom: 50, left: 50 }, duration: 500 });
    }
  };

  const showCircle = (center, radius) => {
    if (!center || !circlePx) return;
    const zoom = Math.min(19, Math.max(3, zoomForRadius(center[1], radius, circlePx)));
    cameraRef.current?.easeTo({ center, zoom, duration: 400 });
  };

  // circle: center and radius follow the map under the fixed ring
  const onRegionChange = (event) => {
    if (draft?.shape.type !== 'circle' || !circlePx) return;
    const { center, zoom } = event.nativeEvent || {};
    if (!center || zoom == null) return;
    const radius = Math.max(10, (circlePx / 2) * metersPerPixel(center[1], zoom));
    setDraft((d) => (d && d.shape.type === 'circle' ? { ...d, shape: { ...d.shape, center: [center[0], center[1]], radius } } : d));
  };

  const newDraft = (type) => {
    setChoosingType(false);
    const center = start ? [start.longitude, start.latitude] : null;
    setDraft({
      id: null,
      name: '',
      shape: type === 'circle' ? { type, center, radius: 200 } : { type, points: [] },
      deviceIds: preferredDevice ? [preferredDevice] : [],
      schedule: defaultSchedule(),
      calendarId: 0,
      cutOnExit: false,
    });
    if (center && type === 'circle') showCircle(center, 200);
    else if (center) cameraRef.current?.easeTo({ center, zoom: 15, duration: 400 });
  };

  const editDraft = (g) => {
    const shape = parseArea(g.area);
    if (!shape) return;
    setDraft({
      id: g.id,
      name: g.name,
      shape,
      deviceIds: g.attributes?.xmPaused ? JSON.parse(g.attributes.xmDevices || '[]') : links[g.id] || [],
      schedule: { ...defaultSchedule(), ...(scheduleOf(g) || {}) },
      calendarId: g.calendarId || 0,
      cutOnExit: Boolean(g.attributes?.xmCutOnExit),
      original: g,
    });
    if (shape.type === 'circle') showCircle(shape.center, shape.radius);
    else fit(shapeRing(shape));
  };

  const onMapPress = (event) => {
    if (!draft || draft.shape.type === 'circle') return;
    const lngLat = event.nativeEvent?.lngLat;
    if (!lngLat) return;
    const point = [lngLat[0], lngLat[1]];
    setDraft((d) => ({ ...d, shape: { ...d.shape, points: [...d.shape.points, point] } }));
  };

  const setSchedule = (patch) => setDraft((d) => ({ ...d, schedule: { ...d.schedule, ...patch } }));
  const toggleDevice = (id) =>
    setDraft((d) => ({
      ...d,
      deviceIds: d.deviceIds.includes(id) ? d.deviceIds.filter((x) => x !== id) : [...d.deviceIds, id],
    }));
  const toggleDay = (day) =>
    setSchedule({
      days: draft.schedule.days.includes(day)
        ? draft.schedule.days.filter((d) => d !== day)
        : [...draft.schedule.days, day],
    });

  // geofence enter / exit alerts are account-wide notification types (they cover every geofence)
  const syncAlerts = async () => {
    const wanted = ['web'];
    if (notificators.includes(WHATSAPP)) wanted.push(WHATSAPP);
    if (notificators.includes(PUSH)) wanted.push(PUSH);
    for (const [type, on] of [
      ['geofenceEnter', alerts.enter],
      ['geofenceExit', alerts.exit],
    ]) {
      const existing = notifications.find((n) => n.type === type);
      if (on && !existing) {
        await apiJson('api/notifications', 'POST', {
          type,
          always: true,
          notificators: wanted.join(','),
          attributes: { xmSms: true },
        });
      } else if (!on && existing && existing.attributes?.xmSms) {
        await apiJson(`api/notifications/${existing.id}`, 'DELETE');
      }
    }
  };

  const linkDevices = async (geofenceId, wanted, current) => {
    for (const deviceId of wanted.filter((id) => !current.includes(id))) {
      await apiJson('api/permissions', 'POST', { deviceId, geofenceId });
    }
    for (const deviceId of current.filter((id) => !wanted.includes(id))) {
      await apiJson('api/permissions', 'DELETE', { deviceId, geofenceId });
    }
  };

  const save = async () => {
    const { shape, schedule } = draft;
    if (shape.type === 'circle' && !shape.center) {
      Alert.alert('Geofence', 'Move the map so the red circle covers the area.');
      return;
    }
    if (shape.type === 'polygon' && shape.points.length < 3) {
      Alert.alert('Geofence', 'Tap at least 3 points on the map for the area.');
      return;
    }
    if (!draft.deviceIds.length) {
      Alert.alert('Geofence', 'Choose at least one vehicle.');
      return;
    }
    const name = draft.name.trim() || `${devices[draft.deviceIds[0]]?.name || 'Vehicle'} area`;
    const { ical, error } = buildCalendar(schedule, name);
    if (error) {
      Alert.alert('Schedule', error);
      return;
    }
    setSaving(true);
    try {
      // schedule -> Traccar calendar (none for "always")
      let calendarId = draft.calendarId || 0;
      if (ical) {
        const body = { name: `Geofence: ${name}`, data: toBase64(ical), attributes: {} };
        calendarId = calendarId
          ? (await apiJson(`api/calendars/${calendarId}`, 'PUT', { ...body, id: calendarId })).id
          : (await apiJson('api/calendars', 'POST', body)).id;
      } else if (calendarId) {
        await apiJson(`api/calendars/${calendarId}`, 'DELETE').catch(() => {});
        calendarId = 0;
      }
      const original = draft.original || {};
      const paused = Boolean(original.attributes?.xmPaused);
      const attributes = { ...(original.attributes || {}), xmSchedule: JSON.stringify(schedule) };
      if (paused) attributes.xmDevices = JSON.stringify(draft.deviceIds);
      // the server stops the engine after the vehicle leaves (at 20 km/h or slower)
      if (draft.cutOnExit) attributes.xmCutOnExit = true;
      else delete attributes.xmCutOnExit;
      const body = { ...original, name, area: toWkt(shape), calendarId, attributes };
      const geofence = draft.id
        ? await apiJson(`api/geofences/${draft.id}`, 'PUT', { ...body, id: draft.id })
        : await apiJson('api/geofences', 'POST', body);
      if (!paused) await linkDevices(geofence.id, draft.deviceIds, draft.id ? links[draft.id] || [] : []);
      await syncAlerts();
      setDraft(null);
      await load();
      fit(shapeRing(shape));
    } catch (e) {
      Alert.alert('Save failed', String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  // pause = unlink the vehicles (kept in the geofence) so it stops working until resumed
  const togglePause = async (g) => {
    try {
      const paused = Boolean(g.attributes?.xmPaused);
      const attributes = { ...(g.attributes || {}) };
      if (paused) {
        const ids = JSON.parse(attributes.xmDevices || '[]');
        delete attributes.xmPaused;
        delete attributes.xmDevices;
        await apiJson(`api/geofences/${g.id}`, 'PUT', { ...g, attributes });
        await linkDevices(g.id, ids, []);
      } else {
        const ids = links[g.id] || [];
        attributes.xmPaused = true;
        attributes.xmDevices = JSON.stringify(ids);
        await apiJson(`api/geofences/${g.id}`, 'PUT', { ...g, attributes });
        await linkDevices(g.id, [], ids);
      }
      await load();
    } catch (e) {
      Alert.alert('Geofence', String(e.message || e));
    }
  };

  const remove = (g) =>
    Alert.alert('Delete geofence', `Delete "${g.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiJson(`api/geofences/${g.id}`, 'DELETE');
            if (g.calendarId) await apiJson(`api/calendars/${g.calendarId}`, 'DELETE').catch(() => {});
            await load();
          } catch (e) {
            Alert.alert('Delete failed', String(e.message || e));
          }
        },
      },
    ]);

  const statusOf = (g) => {
    if (g.attributes?.xmPaused) return { text: 'Paused', color: colors.inactive };
    if (isExpired(scheduleOf(g))) return { text: 'Expired', color: colors.amber };
    if (!(links[g.id] || []).length) return { text: 'No vehicle', color: colors.amber };
    return { text: 'Active', color: colors.moving };
  };

  const s = draft?.schedule;

  return (
    <View style={ui.screen}>
      <View
        style={{ height: draft ? '48%' : '40%' }}
        onLayout={(e) => setMapSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      >
      <TrackMap
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        cars={cars}
        onPress={onMapPress}
        onRegionChange={onRegionChange}
        initialViewState={start ? { center: [start.longitude, start.latitude], zoom: 14 } : { center: [69.3451, 30.3753], zoom: 4.5 }}
      >
        <GeoJSONSource id="geofences" data={saved}>
          <Layer
            id="geofence-fill"
            type="fill"
            paint={{ 'fill-color': ['case', ['==', ['get', 'paused'], 1], '#94A3B8', RED], 'fill-opacity': 0.15 }}
          />
          <Layer
            id="geofence-line"
            type="line"
            paint={{ 'line-color': ['case', ['==', ['get', 'paused'], 1], '#94A3B8', RED], 'line-width': 2 }}
          />
        </GeoJSONSource>
        <GeoJSONSource id="geofence-draft" data={draftShape}>
          <Layer id="draft-fill" type="fill" paint={{ 'fill-color': RED, 'fill-opacity': 0.25 }} />
          <Layer id="draft-line" type="line" paint={{ 'line-color': RED, 'line-width': 3, 'line-dasharray': [2, 1] }} />
        </GeoJSONSource>
        <GeoJSONSource id="geofence-draft-points" data={draftPoints}>
          <Layer
            id="draft-points"
            type="circle"
            paint={{ 'circle-radius': 7, 'circle-color': '#FFF', 'circle-stroke-color': RED, 'circle-stroke-width': 3 }}
          />
        </GeoJSONSource>
      </TrackMap>
      {draft?.shape.type === 'circle' && circlePx > 0 && (
        <View style={styles.ringBox} pointerEvents="none">
          <View style={[styles.ring, { width: circlePx, height: circlePx, borderRadius: circlePx / 2 }]} />
          <View style={styles.ringDot} />
          <Text style={[styles.ringLabel, { top: (mapSize.height - circlePx) / 2 - 26 }]}>
            {`Radius ${radiusText(draft.shape.radius)}`}
          </Text>
        </View>
      )}
      {draft && (
        <PlaceSearch
          onPick={(place) => {
            if (draft.shape.type === 'circle') {
              showCircle([place.lon, place.lat], draft.shape.radius);
            } else if (place.bbox) {
              const [south, north, west, east] = place.bbox;
              fit([[west, south], [east, north]]);
            } else {
              cameraRef.current?.easeTo({ center: [place.lon, place.lat], zoom: place.city ? 12 : 15, duration: 500 });
            }
          }}
        />
      )}
      {draft && (
        <View style={styles.hint} pointerEvents="none">
          <Text style={styles.hintText}>
            {draft.shape.type === 'circle'
              ? 'Move and zoom the map: the area inside the red circle is the geofence'
              : `Tap the map to add corners (${draft.shape.points.length} added)`}
          </Text>
        </View>
      )}
      </View>

      <ScrollView contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
        {draft ? (
          <>
            <Card title={`${draft.id ? 'Edit' : 'New'} ${draft.shape.type === 'circle' ? 'circle' : 'polygon'} geofence`}>
              <Field label="Name" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} placeholder="Home, Office, School…" />
              {draft.shape.type === 'circle' ? (
                <>
                  <Text style={[ui.label, { marginTop: 12 }]}>{`Radius: ${radiusText(draft.shape.radius)}`}</Text>
                  <Text style={ui.help}>Zoom in for a smaller area, zoom out for a bigger one, or pick a size:</Text>
                  <Chips
                    options={radii}
                    value={radii.find((r) => Math.abs(r.value - draft.shape.radius) < r.value * 0.03)?.value}
                    onChange={(radius) => showCircle(draft.shape.center, radius)}
                  />
                  {start && (
                    <Button
                      title="Center on the vehicle"
                      icon="my-location"
                      outline
                      style={{ marginTop: 10 }}
                      onPress={() => {
                        const p = positions[draft.deviceIds[0]] || start;
                        showCircle([p.longitude, p.latitude], draft.shape.radius);
                      }}
                    />
                  )}
                </>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                  <Button
                    title="Undo point"
                    icon="undo"
                    outline
                    style={{ flex: 1 }}
                    disabled={!draft.shape.points.length}
                    onPress={() => setDraft({ ...draft, shape: { ...draft.shape, points: draft.shape.points.slice(0, -1) } })}
                  />
                  <Button
                    title="Clear"
                    icon="layers-clear"
                    outline
                    color={colors.offline}
                    style={{ flex: 1 }}
                    disabled={!draft.shape.points.length}
                    onPress={() => setDraft({ ...draft, shape: { ...draft.shape, points: [] } })}
                  />
                </View>
              )}
            </Card>

            <Card title="Vehicles" subtitle="The geofence works for the vehicles you select.">
              <Chips options={deviceList.map((d) => ({ value: d.id, label: d.name }))} value={draft.deviceIds} onChange={toggleDevice} />
            </Card>

            <Card title="Schedule" subtitle="When the geofence is active.">
              <Chips options={modes} value={s.mode} onChange={(mode) => setSchedule({ mode })} />
              {s.mode === 'always' && <Text style={ui.help}>Active all the time until you pause or delete it.</Text>}
              {s.mode === 'once' && (
                <>
                  <View style={styles.row2}>
                    <Field style={{ flex: 1 }} label="Start date" value={s.startDate} onChangeText={(startDate) => setSchedule({ startDate })} placeholder="2026-11-24" />
                    <Field style={{ width: 100 }} label="Time" value={s.startTime} onChangeText={(startTime) => setSchedule({ startTime })} placeholder="09:00" />
                  </View>
                  <View style={styles.row2}>
                    <Field style={{ flex: 1 }} label="End date" value={s.endDate} onChangeText={(endDate) => setSchedule({ endDate })} placeholder="2026-11-24" />
                    <Field style={{ width: 100 }} label="Time" value={s.endTime} onChangeText={(endTime) => setSchedule({ endTime })} placeholder="18:00" />
                  </View>
                  <Text style={ui.help}>Works only in this period, then expires by itself.</Text>
                </>
              )}
              {(s.mode === 'daily' || s.mode === 'days') && (
                <>
                  {s.mode === 'days' && (
                    <>
                      <Text style={[ui.label, { marginTop: 12 }]}>Days</Text>
                      <Chips options={DAYS} value={s.days} onChange={toggleDay} />
                    </>
                  )}
                  <View style={styles.row2}>
                    <Field style={{ flex: 1 }} label="From (24 h)" value={s.from} onChangeText={(from) => setSchedule({ from })} placeholder="22:00" />
                    <Field style={{ flex: 1 }} label="To (24 h)" value={s.to} onChangeText={(to) => setSchedule({ to })} placeholder="06:00" />
                  </View>
                  <Text style={ui.help}>A window like 22:00 → 06:00 runs through the night.</Text>
                  <Text style={[ui.label, { marginTop: 12 }]}>Ends</Text>
                  <Chips
                    options={[
                      { value: 'never', label: 'Never' },
                      { value: 'date', label: 'On a date' },
                    ]}
                    value={s.ends ? 'date' : 'never'}
                    onChange={(v) => setSchedule({ ends: v === 'date' ? s.ends || s.endDate : '' })}
                  />
                  {Boolean(s.ends) && (
                    <Field label="Last day" value={s.ends} onChangeText={(ends) => setSchedule({ ends })} placeholder="2026-12-31" />
                  )}
                </>
              )}
            </Card>

            {canCut && (
              <Card title="Engine cut-off" subtitle="Stop the engine when the vehicle leaves this geofence (while the schedule is active).">
                <Chips
                  options={[
                    { value: false, label: 'No' },
                    { value: true, label: 'Yes, cut the engine' },
                  ]}
                  value={Boolean(draft.cutOnExit)}
                  onChange={(cutOnExit) => setDraft({ ...draft, cutOnExit })}
                />
                {draft.cutOnExit && (
                  <Text style={[ui.help, { color: colors.offline }]}>
                    For safety the engine is cut only when the vehicle is at 20 km/h or slower (the international safe
                    cut-off rule; many trackers also check this themselves). If the vehicle comes back inside first,
                    nothing is cut. Use Engine Resume to start it again.
                  </Text>
                )}
              </Card>
            )}

            <Card title="Alerts" subtitle="On the app and WhatsApp. These settings apply to all geofences.">
              <SwitchRow label="Vehicle enters a geofence" value={alerts.enter} onValueChange={(enter) => setAlerts({ ...alerts, enter })} />
              <SwitchRow label="Vehicle leaves a geofence" value={alerts.exit} onValueChange={(exit) => setAlerts({ ...alerts, exit })} />
            </Card>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Cancel" outline color={colors.muted} style={{ flex: 1 }} onPress={() => setDraft(null)} />
              <Button title="Save" icon="check" color={RED} style={{ flex: 1 }} loading={saving} onPress={save} />
            </View>
          </>
        ) : (
          <>
            <Button title="New geofence" icon="add-location-alt" color={RED} onPress={() => setChoosingType(true)} />
            <Card>
              {geofences.length === 0 && <Empty text="No geofences yet" />}
              {geofences.map((g) => {
                const shape = parseArea(g.area);
                const status = statusOf(g);
                const vehicleIds = g.attributes?.xmPaused ? JSON.parse(g.attributes.xmDevices || '[]') : links[g.id] || [];
                const names = vehicleIds.map((id) => devices[id]?.name).filter(Boolean).join(', ');
                return (
                  <Pressable key={g.id} style={ui.row} onPress={() => fit(shapeRing(shape))}>
                    <MaterialCommunityIcons
                      name={shape?.type === 'circle' ? 'circle-outline' : 'vector-polygon'}
                      size={26}
                      color={g.attributes?.xmPaused ? colors.inactive : RED}
                    />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={[ui.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>{g.name}</Text>
                        <Text style={[styles.badge, { color: status.color, backgroundColor: `${status.color}1A` }]}>{status.text}</Text>
                      </View>
                      <Text style={ui.rowSub}>
                        {shape?.type === 'circle' ? `Circle ${Math.round(shape.radius)} m` : `Polygon, ${shape?.points.length || 0} corners`}
                        {` • ${describeSchedule(scheduleOf(g))}`}
                        {g.attributes?.xmCutOnExit ? ' • ⛔ Engine cut on exit' : ''}
                      </Text>
                      <Text style={ui.rowSub} numberOfLines={2}>{names ? `🚗 ${names}` : 'No vehicle selected'}</Text>
                    </View>
                    <Pressable onPress={() => editDraft(g)} hitSlop={8} style={styles.icon}>
                      <MaterialIcons name="edit" size={21} color={colors.teal} />
                    </Pressable>
                    <Pressable onPress={() => togglePause(g)} hitSlop={8} style={styles.icon}>
                      <MaterialIcons name={g.attributes?.xmPaused ? 'play-circle-outline' : 'pause-circle-outline'} size={22} color={colors.muted} />
                    </Pressable>
                    <Pressable onPress={() => remove(g)} hitSlop={8} style={styles.icon}>
                      <MaterialIcons name="delete-outline" size={22} color={colors.offline} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </Card>
          </>
        )}
      </ScrollView>

      <Modal transparent animationType="fade" visible={choosingType} onRequestClose={() => setChoosingType(false)}>
        <Pressable style={styles.backdrop} onPress={() => setChoosingType(false)}>
          <View style={[styles.sheet, { paddingBottom: 24 + insets.bottom }]}>
            <Text style={styles.sheetTitle}>Choose geofence type</Text>
            {[
              {
                type: 'circle',
                icon: 'circle-outline',
                title: 'Circular',
                text: 'A circle around one point, e.g. home or office. Tap the map for the center and pick the radius.',
              },
              {
                type: 'polygon',
                icon: 'vector-polygon',
                title: 'Polygon',
                text: 'Any shape, e.g. a whole society, a city area or a route. Tap the map at each corner.',
              },
            ].map((option) => (
              <Pressable key={option.type} style={styles.option} onPress={() => newDraft(option.type)}>
                <View style={styles.optionIcon}>
                  <MaterialCommunityIcons name={option.icon} size={28} color="#FFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.optionTitle}>{option.title}</Text>
                  <Text style={styles.optionText}>{option.text}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={24} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    right: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.8)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
  },
  hintText: { color: '#FFF', fontWeight: '600', fontSize: 12, textAlign: 'center' },
  ringBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 3, borderColor: RED, backgroundColor: 'rgba(220,38,38,0.14)' },
  ringDot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: RED, borderWidth: 2, borderColor: '#FFF' },
  ringLabel: {
    position: 'absolute',
    backgroundColor: RED,
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  row2: { flexDirection: 'row', gap: 10 },
  badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  icon: { paddingHorizontal: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36, gap: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 4 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: RED, alignItems: 'center', justifyContent: 'center' },
  optionTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  optionText: { fontSize: 13, color: colors.muted, marginTop: 2, lineHeight: 18 },
});
