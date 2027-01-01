import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import { api } from '../api/server';
import ShareLinkModal from './ShareLinkModal';
import ExpiredNote from './ExpiredNote';
import { logWarn } from '../state/log';
import { colors, duration, formatDateTime, getState, isExpired, kmh, since, stateInfo } from '../state/status';
import { isManager, rightsOf } from '../state/role';
import { useApp } from '../state/AppState';
import { prefetchPlayback } from '../state/prefetch';
import { vehicleIcon } from '../state/vehicleLook';
import { keepTodayKm, todayKmOf, todayStart } from '../state/preload';
import { videoChannels } from '../state/trackerSetup';

const actionColors = {
  video: '#7C3AED',
  geofence: '#DC2626',
  playback: '#10B981',
  trips: '#F59E0B',
  commands: '#007080',
  navigate: '#14B8A6',
  more: '#64748B',
};

const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const addressCache = new Map();
const googleKey = Constants.expoConfig?.extra?.googleKey;

// Address from the server geocoder first (the same full local-language address as the website),
// then Google as a backup. Every request has a time limit: on some phones a request to Google
// never answers, which used to block the server lookup.
async function lookupAddress(latitude, longitude) {
  try {
    // local=true: place names in the local language (Urdu), as before; reports stay in English
    const text = await api(`api/server/geocode?latitude=${latitude}&longitude=${longitude}&local=true`, { timeout: 12000, raw: true });
    let value = String(text || '').trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        // keep as is
      }
    }
    if (value) return value;
    logWarn('address', 'server geocode returned no address');
  } catch (error) {
    logWarn('address', 'server geocode failed', error);
  }
  if (!googleKey) throw new Error('no address');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${googleKey}`,
      { signal: controller.signal },
    );
    const json = await response.json();
    const result = (json.results || []).find((r) => !(r.types || []).includes('plus_code'));
    if (result?.formatted_address) return result.formatted_address;
    throw new Error(`Google geocode ${json.status} ${json.error_message || ''}`);
  } catch (error) {
    throw controller.signal.aborted ? new Error('Google geocode timeout') : error;
  } finally {
    clearTimeout(timer);
  }
}

// Address of the vehicle, kept up to date while it drives: looked up again when the vehicle has
// moved about 50 m, at most every 10 s, and re-checked every 30 s (a failed lookup is retried then).
const ADDRESS_MOVE_M = 50;
const ADDRESS_MIN_GAP_MS = 10000;
const ADDRESS_TICK_MS = 30000;
const metres = (a, b) => {
  const k = Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot((a.latitude - b.latitude) * 111320, (a.longitude - b.longitude) * 111320 * k);
};

export function useAddress(position) {
  // the address saved with the position is in the server's report language (English): it is shown only
  // when the local-language lookup fails
  const [address, setAddress] = useState(undefined);
  const latest = useRef(position);
  latest.current = position;
  const state = useRef({ done: null, at: 0, busy: false }); // last looked-up point

  const check = useCallback(() => {
    const p = latest.current;
    if (!p) return;
    const st = state.current;
    // another vehicle (or a long jump): do not keep showing the old address
    const jumped = st.done && metres(st.done, p) > 2000;
    if (jumped) {
      setAddress(undefined);
      st.done = null;
      st.at = 0;
    }
    if (st.busy || Date.now() - st.at < ADDRESS_MIN_GAP_MS) return;
    if (st.done && metres(st.done, p) < ADDRESS_MOVE_M) return;
    const key = `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`;
    if (addressCache.has(key)) {
      setAddress(addressCache.get(key));
      st.done = p;
      return;
    }
    st.busy = true;
    st.at = Date.now();
    lookupAddress(p.latitude, p.longitude)
      .then((text) => {
        if (!text) return;
        addressCache.set(key, text);
        setAddress(text);
        st.done = p;
      })
      .catch((error) => {
        logWarn('address', 'lookup failed, trying again soon', error);
        if (latest.current?.address) setAddress(latest.current.address);
      })
      .finally(() => {
        st.busy = false;
      });
  }, []);

  useEffect(check, [position?.latitude, position?.longitude, position?.address, check]);
  useEffect(() => {
    const timer = setInterval(check, ADDRESS_TICK_MS);
    return () => clearInterval(timer);
  }, [check]);
  return address;
}

// Car battery voltage arrives in separate info packets, so the newest position may not carry it:
// fall back to the latest voltage seen in the last 12 hours.
export function useVoltage(deviceId, attributes) {
  const [found, setFound] = useState(null);
  const live = attributes.power ?? null;
  useEffect(() => {
    if (live != null) return undefined;
    let active = true;
    const to = new Date();
    const from = new Date(to.getTime() - 12 * 3600 * 1000);
    api(`api/reports/route?deviceId=${deviceId}&from=${from.toISOString()}&to=${to.toISOString()}`, { timeout: 15000 })
      .then((items) => {
        const last = [...items].reverse().find((p) => p.attributes?.power != null || p.attributes?.battery != null);
        if (active && last) setFound({ power: last.attributes.power, battery: last.attributes.battery, time: last.deviceTime || last.fixTime });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [deviceId, live]);
  if (live != null) return { power: live, battery: attributes.battery };
  return found || { battery: attributes.battery };
}

const accCache = new Map(); // `${deviceId}:${ignition}` -> { at, value }

export function useAccSince(deviceId, ignition) {
  const cacheKey = `${deviceId}:${ignition}`;
  const [value, setValue] = useState(() => accCache.get(cacheKey)?.value || {});
  useEffect(() => {
    let active = true;
    const cached = accCache.get(cacheKey);
    if (cached) setValue(cached.value);
    // fetched again at most once a minute (popups are redrawn on every fix)
    if (cached && Date.now() - cached.at < 60000) return undefined;
    const now = new Date();
    const from = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    Promise.all([
      api(`api/reports/events?deviceId=${deviceId}&type=ignitionOn&type=ignitionOff&from=${from}&to=${now.toISOString()}`),
      api(`api/reports/summary?deviceId=${deviceId}&from=${start.toISOString()}&to=${now.toISOString()}`),
    ])
      .then(([events, summary]) => {
        if (!active) return;
        const last = events.reduce(
          (latest, e) => (!latest || new Date(e.eventTime) > new Date(latest.eventTime) ? e : latest),
          null,
        );
        const result = { accSince: last?.eventTime, accOn: last ? last.type === 'ignitionOn' : undefined, today: summary[0]?.distance };
        accCache.set(cacheKey, { at: Date.now(), value: result });
        setValue(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);
  return value;
}

export default function VehicleSheet({ device, position, onClose, onHeight, variant = 'full', bottomOffset = 0 }) {
  const { user, fleet } = useApp();
  const rights = rightsOf(user);
  // today's playback loads in the background, so Playback opens at once
  useEffect(() => {
    if (!rights.can('playback')) return undefined;
    const timer = setTimeout(() => prefetchPlayback(device.id), 1500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device.id]);
  const [expanded, setExpanded] = useState(false);
  const [sharing, setSharing] = useState(false);
  const attributes = position?.attributes || {};
  const state = getState(device, position);
  const address = useAddress(position);
  const extras = useAccSince(device.id, attributes.ignition);
  const voltage = useVoltage(device.id, attributes);

  const info = stateInfo(device, position);
  const stateText = {
    moving: `Moving ${kmh(position?.speed)} km/h${info.details[1] ? ` · ${info.details[1].text}` : ''}`,
    idle: `Idle ${info.badge} ${position?.valid === false ? 'LBS' : 'GPS'}`,
    static: `Static ${info.badge} ${position?.valid === false ? 'LBS' : 'GPS'}`,
    offline: isExpired(device) ? 'Expired' : `Offline ${info.badge}`,
    inactive: 'Inactive',
  }[state];

  // options the dealer has switched off for this customer are left out (Rights)
  const allowed = { geofence: rights.can('geofences'), playback: rights.can('playback'), commands: rights.commands, navigate: rights.can('navigate'), trips: rights.can('playback'), share: rights.can('share') };
  const hasVideo = videoChannels(device) > 0;
  const actions = [
    // video cameras (H20P, H18P): Video comes first, like WanWay
    ...(hasVideo ? [{ key: 'video', label: 'Video', icon: 'videocam', onPress: () => router.push(`/device/${device.id}/video`) }] : []),
    { key: 'geofence', label: 'Geofence', icon: 'fence', onPress: () => router.push(`/geofences?deviceId=${device.id}`) },
    {
      key: 'playback',
      label: 'Playback',
      icon: 'history',
      onPress: () => router.push(`/device/${device.id}/playback`),
    },
    // dash cams have Video in front: six buttons did not fit on small phones, commands are in More
    ...(hasVideo
      ? []
      : [{ key: 'commands', label: 'Commands', icon: 'code', onPress: () => router.push(`/device/${device.id}/commands`) }]),
    {
      key: 'navigate',
      label: 'Navigate',
      icon: 'navigation',
      onPress: () =>
        position &&
        Linking.openURL(
          `https://www.google.com/maps/dir/?api=1&destination=${position.latitude},${position.longitude}`,
        ),
    },
    // last: Trips, reports and every tracker function are on the More page
    { key: 'more', label: 'More', icon: 'apps', onPress: () => router.push(`/device/${device.id}/more`) },
  ].filter((a) => allowed[a.key] !== false);

  const rows = [
    ['schedule', formatDateTime(device.lastUpdate)],
    ['place', formatDateTime(position?.fixTime, false)],
    ['memory', device.model || '--'],
    [
      'vpn-key',
      attributes.ignition === undefined
        ? '--'
        : `ACC ${attributes.ignition ? 'ON' : 'OFF'}${extras.accSince ? ` (${since(extras.accSince)})` : ''}`,
      attributes.ignition ? colors.moving : undefined,
    ],
    ['speed', position ? `${kmh(position.speed)} km/h` : null, position?.speed > 1 ? colors.moving : undefined],
    ['explore', position?.course != null ? `${compass(position.course)} ${Math.round(position.course)}°` : null],
    ['signal-cellular-alt', attributes.rssi != null ? `GSM ${attributes.rssi}` : null],
    [
      'bolt',
      voltage.power != null
        ? `${Number(voltage.power).toFixed(1)} V${voltage.time ? ` (${since(voltage.time)} ago)` : ''}`
        : null,
    ],
    ['battery-charging-full', voltage.battery != null ? `Backup ${Number(voltage.battery).toFixed(2)} V` : null],
    ['battery-std', attributes.batteryLevel != null ? `${attributes.batteryLevel}%` : null],
    ['satellite-alt', attributes.sat != null ? String(attributes.sat) : null],
    ['route', extras.today != null ? `Today ${(extras.today / 1000).toFixed(1)} km` : null],
  ].filter((row) => row[1] != null);

  // compact card (Full Map, Dashboard, Split) and big card (Simple Mode); tap the handle for everything
  if (variant !== 'full' && !expanded) {
    const big = variant === 'large';
    const speed = position ? `${kmh(position.speed)} km/h` : '--';
    const acc = attributes.ignition === undefined ? null : `ACC ${attributes.ignition ? 'ON' : 'OFF'}`;
    return (
      <View
        style={[styles.sheet, styles.floating, { bottom: bottomOffset }]}
        onLayout={(e) => onHeight?.(Math.round(e.nativeEvent.layout.height) + bottomOffset)}
      >
        <Pressable style={styles.handle} onPress={() => setExpanded(true)}>
          <MaterialIcons name="expand-less" size={24} color={colors.muted} />
        </Pressable>
        <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.name, big && { fontSize: 24 }]} numberOfLines={1}>{device.name}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <MaterialIcons name="close" size={big ? 28 : 22} color={colors.muted} />
            </Pressable>
          </View>
          <Text style={[styles.pill, { color: colors[state], backgroundColor: `${colors[state]}1A` }, big && { fontSize: 18 }]}>
            {stateText}
          </Text>
          {isExpired(device) && <ExpiredNote device={device} />}
          {!big && (
            <Text style={styles.compactMeta} numberOfLines={1}>
              {[speed, acc, voltage.power != null ? `${Number(voltage.power).toFixed(1)} V` : null].filter(Boolean).join('  •  ')}
            </Text>
          )}
          {position && (
            <Text style={[styles.compactAddress, big && { fontSize: 17, lineHeight: 24 }]} numberOfLines={big ? 3 : 1}>
              {address || `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`}
            </Text>
          )}
          {big ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              {[
                ['navigation', 'Navigate', '#14B8A6', actions.find((a) => a.key === 'navigate').onPress],
                ['share', 'Share', '#2563EB', () => setSharing(true)],
                ['history', 'Playback', '#10B981', actions.find((a) => a.key === 'playback').onPress],
              ].map(([icon, label, color, onPress]) => (
                <Pressable key={label} style={[styles.bigAction, { backgroundColor: color }]} onPress={onPress}>
                  <MaterialIcons name={icon} size={28} color="#FFF" />
                  <Text style={styles.bigActionText}>{label}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.chips}>
              {[...actions.filter((a) => a.key !== 'more'), { key: 'trips', label: 'Trips', icon: 'timeline', onPress: () => router.push(`/device/${device.id}/trips`) }, { key: 'share', label: 'Share', icon: 'share', onPress: () => setSharing(true) }, ...actions.filter((a) => a.key === 'more')].filter((a) => allowed[a.key] !== false).map((action) => (
                <Pressable key={action.key} style={styles.chip} onPress={action.onPress}>
                  <MaterialIcons name={action.icon} size={18} color={actionColors[action.key] || colors.teal} />
                  <Text style={styles.chipText}>{action.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        <ShareLinkModal device={device} visible={sharing} onClose={() => setSharing(false)} />
      </View>
    );
  }

  return (
    <View
      style={[styles.sheet, { maxHeight: expanded ? '82%' : '50%', bottom: bottomOffset }]}
      onLayout={(e) => !expanded && onHeight?.(Math.round(e.nativeEvent.layout.height))}
    >
      <Pressable style={styles.handle} onPress={() => setExpanded(!expanded)}>
        <MaterialIcons name={expanded ? 'expand-more' : 'expand-less'} size={26} color={colors.muted} />
      </Pressable>
      <ScrollView>
        <View style={styles.section}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={1}>
              {device.name}
            </Text>
            {rights.can('share') && (
              <Pressable onPress={() => setSharing(true)} hitSlop={10} style={{ marginRight: 18 }}>
                <MaterialIcons name="share" size={22} color={colors.teal} />
              </Pressable>
            )}
            {rights.editVehicles && (
              <Pressable onPress={() => router.push(`/devices?id=${device.id}`)} hitSlop={10} style={{ marginRight: 18 }}>
                <MaterialIcons name="edit" size={22} color={colors.teal} />
              </Pressable>
            )}
            <Pressable onPress={onClose} hitSlop={10}>
              <MaterialIcons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>
          <Text style={[styles.pill, { color: colors[state], backgroundColor: `${colors[state]}1A` }]}>
            {stateText}
          </Text>
          {isExpired(device) && <ExpiredNote device={device} />}
          <View style={styles.actions}>
            {actions.map((action) => (
              <Pressable key={action.key} style={styles.action} onPress={action.onPress}>
                <View style={[styles.actionIcon, { backgroundColor: actionColors[action.key] }]}>
                  <MaterialIcons name={action.icon} size={26} color="#FFF" />
                </View>
                <Text style={styles.actionLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {position && (
          <View style={styles.section}>
            <View style={styles.addressRow}>
              <MaterialIcons name="location-on" size={20} color={colors.teal} />
              <Text style={styles.address}>{address || `${position.latitude.toFixed(6)}, ${position.longitude.toFixed(6)}`}</Text>
            </View>
            <View style={styles.grid}>
              {rows.map(([icon, text, color]) => (
                <View key={icon} style={styles.cell}>
                  <MaterialIcons name={icon} size={18} color={colors.muted} />
                  <Text style={[styles.cellText, color && { color, fontWeight: '700' }]} numberOfLines={1}>
                    {text}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}
        <DeviceInfo device={device} attributes={attributes} user={user} fleet={fleet} state={getState(device, position)} />
      </ScrollView>
      <ShareLinkModal device={device} visible={sharing} onClose={() => setSharing(false)} />
    </View>
  );
}

// Like WanWay, under the address: IMEI (copy), model, whose vehicle it is, activation and expiry dates,
// total and today's mileage
function DeviceInfo({ device, attributes, user, fleet, state }) {
  // today's km: loaded for all vehicles after sign-in (state/preload.js), refreshed for this one now
  const [today, setToday] = useState(() => todayKmOf(device.id));
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    setToday(todayKmOf(device.id));
    const from = todayStart();
    api(`api/reports/summary?deviceId=${device.id}&from=${from.toISOString()}&to=${new Date().toISOString()}`, { timeout: 15000 })
      .then((rows) => {
        const distance = rows?.[0]?.distance ?? null;
        if (distance != null) keepTodayKm(device.id, distance);
        if (active) setToday(distance);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [device.id]);
  const owners = (fleet?.owners?.[device.id] || []).map((id) => fleet.names?.[id]).filter(Boolean);
  const customer = owners.length ? owners.join(', ') : isManager(user) ? 'In stock (not given)' : user?.name;
  const day = (time) => (time ? formatDateTime(time, false) : null);
  const rows = [
    ['Equipment model', device.model],
    ['Customer', customer],
    ['SIM', device.phone],
    ['Activation date', device.attributes?.xmActivated],
    ['Expire date', day(device.expirationTime)],
  ].filter(([, value]) => value);
  return (
    <View style={styles.section}>
      <View style={styles.infoTop}>
        {/* the vehicle's own icon (type chosen for it) in the colour of its state, as on the map */}
        <View style={[styles.infoIcon, { backgroundColor: `${stateColors[state] || colors.inactive}14`, borderColor: `${stateColors[state] || colors.inactive}40` }]}>
          {vehicleIcon(device, state).image ? (
            <Image source={vehicleIcon(device, state).image} style={styles.infoImage} resizeMode="contain" />
          ) : (
            <MaterialIcons name="directions-car" size={34} color={stateColors[state] || colors.teal} />
          )}
          <Text style={[styles.infoState, { color: stateColors[state] || colors.muted }]} numberOfLines={1}>
            {stateNames[state] || ''}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <Pressable
            style={styles.imeiRow}
            onPress={async () => {
              await Clipboard.setStringAsync(device.uniqueId);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            hitSlop={6}
          >
            <Text style={styles.infoText}>{`IMEI: ${device.uniqueId}`}</Text>
            <MaterialIcons name={copied ? 'check' : 'content-copy'} size={16} color={colors.teal} />
          </Pressable>
          {rows.map(([label, value]) => (
            <Text key={label} style={styles.infoText} numberOfLines={2}>{`${label}: ${value}`}</Text>
          ))}
        </View>
      </View>
      <View style={styles.infoLine}>
        <Text style={styles.infoLabel}>Total mileage</Text>
        <Text style={styles.infoValue}>{attributes.totalDistance != null ? `${Math.round(attributes.totalDistance / 1000)} km` : '--'}</Text>
      </View>
      <View style={styles.infoLine}>
        <Text style={styles.infoLabel}>Today mileage</Text>
        <Text style={styles.infoValue}>{today != null ? `${(today / 1000).toFixed(2)} km` : '--'}</Text>
      </View>
      <Text style={[styles.meta, { marginTop: 8 }]}>{device.lastUpdate ? `Last update ${since(device.lastUpdate)} ago` : 'No data from the tracker yet'}</Text>
    </View>
  );
}

export const durationText = duration;

const stateColors = { moving: colors.moving, idle: colors.idle, static: colors.static, offline: colors.offline, inactive: colors.inactive };
const stateNames = { moving: 'Moving', idle: 'Idle', static: 'Static', offline: 'Offline', inactive: 'Inactive' };

const styles = StyleSheet.create({
  // space from the card's top edge, so the icon and the IMEI do not touch it
  infoTop: { flexDirection: 'row', gap: 14, alignItems: 'center', marginTop: 14, paddingTop: 4 },
  infoIcon: { width: 78, height: 84, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  infoImage: { width: 54, height: 54 },
  infoState: { fontSize: 11, fontWeight: '700', marginTop: 4 },
  imeiRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { fontSize: 14, color: colors.muted },
  infoLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.background, marginTop: 10 },
  infoLabel: { fontSize: 15, color: colors.text },
  infoValue: { fontSize: 15, color: colors.text, fontWeight: '600' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    elevation: 16,
  },
  handle: { alignItems: 'center', paddingTop: 4 },
  floating: { left: 10, right: 10, borderRadius: 18 },
  compactMeta: { marginTop: 6, fontSize: 14, fontWeight: '600', color: colors.text },
  compactAddress: { marginTop: 4, fontSize: 13, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.subtle },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  bigAction: { flex: 1, height: 72, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
  bigActionText: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  section: { paddingHorizontal: 16, paddingBottom: 14, borderBottomWidth: 8, borderBottomColor: colors.background },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, fontSize: 20, fontWeight: '800', color: colors.text },
  pill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    fontSize: 14,
    fontWeight: '600',
    overflow: 'hidden',
  },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  action: { alignItems: 'center', flex: 1, minWidth: 0 },
  actionIcon: { width: 50, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { marginTop: 6, fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center', alignSelf: 'stretch', paddingHorizontal: 1 },
  addressRow: { flexDirection: 'row', gap: 8, paddingTop: 12 },
  address: { flex: 1, fontSize: 15, fontWeight: '500', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  cell: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  cellText: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.muted },
  meta: { fontSize: 14, color: colors.muted, paddingTop: 8, fontWeight: '500' },
});
