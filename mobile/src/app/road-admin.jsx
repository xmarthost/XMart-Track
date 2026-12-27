import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useApp } from '../state/AppState';
import { isAdmin } from '../state/role';
import { colors } from '../state/status';
import { ROAD_GROUPS, roadApi } from '../api/road';
import { Button, Card, Chips, Empty, Field, SwitchRow, ui, useContentStyle } from '../components/ui';
import TrackMap from '../map/TrackMap';

const LAHORE = [74.3436, 31.5497];
const BROADCAST_TYPES = [
  { value: 'closure', label: 'Road closed' },
  { value: 'fog', label: 'Fog' },
  { value: 'danger', label: 'Danger' },
];
const TYPE_LABEL = { police: 'Police check', camera: 'Camera', danger: 'Danger', jam: 'Traffic jam', closure: 'Road closed', fog: 'Fog' };
const PROVIDERS = [
  { value: 'fleet', label: 'XMart vehicles (free)' },
  { value: 'tomtom', label: 'TomTom' },
  { value: 'google', label: 'Google' },
];
const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const when = (ms) => (ms ? new Date(ms).toLocaleString() : '');
const mapsLink = (p) => `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;

// Road data (administrator only): numbers, reports from customers to approve, road closed / fog messages for an
// area, and the server settings of the road alerts.
export default function RoadAdmin() {
  const { user } = useApp();
  const contentStyle = useContentStyle();
  const admin = isAdmin(user);
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [newKey, setNewKey] = useState('');
  const [message, setMessage] = useState('');
  const [settingsMessage, setSettingsMessage] = useState('');
  // broadcast form
  const [type, setType] = useState('closure');
  const [text, setText] = useState('');
  const [radius, setRadius] = useState('1000');
  const [hours, setHours] = useState('6');
  const [center, setCenter] = useState(LAHORE);
  const [sendMessage, setSendMessage] = useState('');
  const cameraRef = useRef(null);

  const load = useCallback(() => {
    roadApi.stats().then(setStats).catch((error) => setMessage(`Could not load: ${error?.message || 'try again'}`));
    roadApi.reports().then((list) => setReports(Array.isArray(list) ? list : [])).catch(() => {});
    roadApi.broadcasts().then((list) => setBroadcasts(Array.isArray(list) ? list : [])).catch(() => {});
    roadApi.settings().then(setSettings).catch(() => {});
  }, []);
  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

  if (!admin) {
    return (
      <View style={[ui.screen, { padding: 16 }]}>
        <Empty text="Only the administrator can open road data." />
      </View>
    );
  }

  const decide = async (report, approve) => {
    try {
      await (approve ? roadApi.approve(report.id) : roadApi.reject(report.id));
      setReports((list) => list.filter((r) => r.id !== report.id));
      setMessage(approve ? 'Approved: it is active for every vehicle.' : 'Rejected.');
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    }
  };

  const useGps = async () => {
    setSendMessage('Finding your position…');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setSendMessage('Location permission is off for XMart Track.');
        return;
      }
      const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const point = [here.coords.longitude, here.coords.latitude];
      setCenter(point);
      cameraRef.current?.easeTo?.({ center: point, zoom: 14, duration: 400 });
      setSendMessage('');
    } catch (error) {
      setSendMessage(`No GPS position: ${error?.message || 'try again'}`);
    }
  };

  const sendBroadcast = async () => {
    if (!text.trim()) {
      setSendMessage('Write the message that is spoken.');
      return;
    }
    const meters = clamp(radius, 300, 5000, 1000);
    const forHours = clamp(hours, 1, 48, 6);
    try {
      await roadApi.broadcast({
        type,
        latitude: center[1],
        longitude: center[0],
        radius: meters,
        message: text.trim(),
        expires: Date.now() + forHours * 3600 * 1000,
      });
      setText('');
      setSendMessage(`Sent: vehicles within ${meters} m hear it for ${forHours} h.`);
      roadApi.broadcasts().then((list) => setBroadcasts(Array.isArray(list) ? list : [])).catch(() => {});
    } catch (error) {
      setSendMessage(`Not sent: ${error?.message || 'try again'}`);
    }
  };

  const endBroadcast = async (item) => {
    try {
      await roadApi.endBroadcast(item.id);
      setBroadcasts((list) => list.filter((b) => b.id !== item.id));
    } catch (error) {
      setSendMessage(`Not ended: ${error?.message || 'try again'}`);
    }
  };

  const serverOff = new Set(settings?.serverOff || []);
  const toggleServer = (key, on) => {
    const next = new Set(serverOff);
    if (on) next.delete(key);
    else next.add(key);
    setSettings({ ...settings, serverOff: [...next] });
  };
  const saveSettings = async () => {
    setSettingsMessage('');
    try {
      const body = { ...settings, tolerance: clamp(settings.tolerance, 0, 50, 5), monthlyCap: Math.max(0, Number(settings.monthlyCap) || 0) };
      delete body.hasTrafficKey;
      delete body.trafficKey;
      if (newKey.trim()) body.trafficKey = newKey.trim();
      await roadApi.saveSettings(body);
      setNewKey('');
      setSettings(await roadApi.settings());
      setSettingsMessage('Saved for all accounts.');
    } catch (error) {
      setSettingsMessage(`Not saved: ${error?.message || 'try again'}`);
    }
  };

  return (
    <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Card title="Road data now" subtitle="Cameras and road points every XMart vehicle is warned about.">
        {stats ? (
          <View style={styles.stats}>
            {[
              ['Cameras', stats.cameras],
              ['Road points', stats.points],
              ['Reports to check', stats.reports],
              ['Messages', stats.broadcasts],
              ['Data version', stats.version],
              ['Traffic calls this month', stats.trafficCallsThisMonth],
            ].map(([label, value]) => (
              <View key={label} style={styles.stat}>
                <Text style={styles.statValue}>{value ?? '–'}</Text>
                <Text style={ui.help}>{label}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={ui.help}>Loading…</Text>
        )}
        <Button title="Reload" icon="refresh" outline onPress={load} style={{ marginTop: 8 }} />
        {message ? <Text style={[ui.help, { marginTop: 6 }]}>{message}</Text> : null}
      </Card>

      <Card title="Reports to check" subtitle="Cameras and danger spots reported by customers. Police checks go live by themselves for 3 hours.">
        {reports.length ? (
          reports.map((r) => (
            <View key={r.id} style={styles.report}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <MaterialIcons name={r.type === 'camera' ? 'photo-camera' : 'warning'} size={20} color={colors.teal} />
                <Text style={[ui.rowTitle, { flex: 1, marginLeft: 8 }]}>
                  {`${TYPE_LABEL[r.type] || r.type}${r.count > 1 ? ` • ${r.count} reports here` : ''}`}
                </Text>
                <Pressable onPress={() => Linking.openURL(mapsLink(r))} hitSlop={8}>
                  <MaterialIcons name="map" size={22} color={colors.teal} />
                </Pressable>
              </View>
              <Text style={ui.help}>{`${when(r.added)}  •  ${Number(r.latitude).toFixed(5)}, ${Number(r.longitude).toFixed(5)}`}</Text>
              {r.note ? <Text style={[ui.help, { color: colors.text }]}>{r.note}</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                <Button title="Approve" icon="check" onPress={() => decide(r, true)} style={{ flex: 1 }} />
                <Button title="Reject" icon="close" outline color="#DC2626" onPress={() => decide(r, false)} style={{ flex: 1 }} />
              </View>
            </View>
          ))
        ) : (
          <Text style={ui.help}>No reports waiting.</Text>
        )}
      </Card>

      <Card title="Message for an area" subtitle="Road closed, fog or danger: every vehicle that drives into the circle hears your message.">
        <Chips options={BROADCAST_TYPES} value={type} onChange={setType} />
        <Field label="Message (spoken as written)" value={text} onChangeText={setText} placeholder="Faizabad par rasta band hai" multiline />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field label="Radius (300-5000 m)" value={radius} onChangeText={setRadius} keyboardType="number-pad" style={{ flex: 1 }} />
          <Field label="Hours (1-48)" value={hours} onChangeText={setHours} keyboardType="number-pad" style={{ flex: 1 }} />
        </View>
        <Text style={[ui.label, { marginTop: 10 }]}>Place: move the map under the cross, or use your GPS</Text>
        <View style={styles.map}>
          <TrackMap
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            initialViewState={{ center: LAHORE, zoom: 11 }}
            onRegionChange={(event) => {
              const c = event?.nativeEvent?.center;
              if (Array.isArray(c) && c.length >= 2) setCenter([c[0], c[1]]);
            }}
          />
          <View pointerEvents="none" style={styles.cross}>
            <MaterialIcons name="add" size={36} color="#DC2626" />
          </View>
        </View>
        <Text style={ui.help}>{`${center[1].toFixed(5)}, ${center[0].toFixed(5)}`}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <Button title="My GPS" icon="my-location" outline onPress={useGps} style={{ flex: 1 }} />
          <Button title="Send" icon="campaign" onPress={sendBroadcast} style={{ flex: 1 }} />
        </View>
        {sendMessage ? <Text style={[ui.help, { marginTop: 6 }]}>{sendMessage}</Text> : null}
        {broadcasts.map((b) => (
          <View key={b.id} style={[styles.report, { flexDirection: 'row', alignItems: 'center' }]}>
            <View style={{ flex: 1 }}>
              <Text style={ui.rowTitle}>{`${TYPE_LABEL[b.type] || b.type} • ${b.radius} m`}</Text>
              <Text style={ui.help} numberOfLines={2}>{b.message}</Text>
              <Text style={ui.help}>{`Until ${when(b.expires)}`}</Text>
            </View>
            <Button title="End" outline color="#DC2626" onPress={() => endBroadcast(b)} />
          </View>
        ))}
      </Card>

      <Card title="Server switches (all accounts)" subtitle="A feature switched off here is off for every account.">
        {settings ? (
          <>
            <Field
              label="Speed tolerance (km/h over the limit)"
              value={String(settings.tolerance ?? 5)}
              onChangeText={(value) => setSettings({ ...settings, tolerance: value.replace(/\D/g, '') })}
              keyboardType="number-pad"
            />
            {ROAD_GROUPS.map((group) => (
              <View key={group.key} style={{ marginTop: 10 }}>
                <Text style={ui.label}>{group.title}</Text>
                {group.items.map((item) => (
                  <SwitchRow key={item.key} label={item.label} value={!serverOff.has(item.key)} onValueChange={(on) => toggleServer(item.key, on)} />
                ))}
              </View>
            ))}
            <Text style={[ui.label, { marginTop: 10 }]}>Traffic data</Text>
            <Chips options={PROVIDERS} value={settings.trafficProvider || 'fleet'} onChange={(value) => setSettings({ ...settings, trafficProvider: value })} />
            {settings.trafficProvider && settings.trafficProvider !== 'fleet' ? (
              <TextInput
                style={[ui.input, { marginTop: 8 }]}
                placeholder={settings.hasTrafficKey ? 'Key saved (type a new one to change it)' : 'API key of the traffic service'}
                placeholderTextColor="#94A3B8"
                value={newKey}
                onChangeText={setNewKey}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}
            <Field
              label="Paid traffic calls per month (0 = no limit)"
              value={String(settings.monthlyCap ?? 0)}
              onChangeText={(value) => setSettings({ ...settings, monthlyCap: value.replace(/\D/g, '') })}
              keyboardType="number-pad"
            />
            <Button title="Save server switches" icon="check" onPress={saveSettings} style={{ marginTop: 10 }} />
            {settingsMessage ? <Text style={[ui.help, { marginTop: 6 }]}>{settingsMessage}</Text> : null}
          </>
        ) : (
          <Text style={ui.help}>Loading…</Text>
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '31%', padding: 8, borderRadius: 10, backgroundColor: colors.background },
  statValue: { fontSize: 18, fontWeight: '700', color: colors.text },
  report: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.background },
  map: { height: 220, marginTop: 6, borderRadius: 12, overflow: 'hidden' },
  cross: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
