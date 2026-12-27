import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { apiJson } from '../api/server';
import { LOCATION_FEATURES, ROAD_GROUPS, ensureRoadCars, loadDriverMode, roadApi, saveDriverMode, saveRoadCars } from '../api/road';
import { colors } from '../state/status';
import { Button, Card, Chips, SwitchRow, ui } from './ui';

const CAMERA_MODES = [
  { value: 'smart', label: 'Smart' },
  { value: 'every', label: 'Every camera' },
  { value: 'off', label: 'Off' },
];
const QUIET = ['', '22-06', '23-07', '00-07'];
const listOf = (value) => String(value || '').split(',').map((v) => v.trim()).filter(Boolean);

const Check = ({ checked, label, onPress }) => (
  <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 }}>
    <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} size={24} color={checked ? colors.teal : colors.muted} />
    <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{label}</Text>
  </Pressable>
);

// "I drive this car" (this phone): road alerts (cameras, speed, police checks...) are spoken only on the phones
// of the people in the car, so an owner at home does not hear every camera.
export function RoadCars({ user, devices, onChange }) {
  const list = useMemo(
    () => Object.values(devices || {}).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [devices],
  );
  const [picked, setPicked] = useState(new Set());
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!user?.id || !list.length) return;
    ensureRoadCars(user.id, list.map((d) => d.id)).then((ids) => {
      setPicked(new Set(ids || []));
      onChange?.(ids || []);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, list.length]);

  const toggle = async (id) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
    try {
      await saveRoadCars(user.id, [...next]);
      onChange?.([...next]);
      setMessage(next.size ? `Saved: road alerts for ${next.size} vehicle${next.size === 1 ? '' : 's'} on this phone.` : 'Saved: no road alerts on this phone.');
    } catch {
      setMessage('Not saved, try again.');
    }
  };

  return (
    <Card title="I drive this car (this phone)" subtitle="Road alerts (cameras, speed, police checks) are spoken only on this phone for the cars ticked here.">
      {list.map((d) => (
        <Check key={d.id} checked={picked.has(d.id)} label={d.name} onPress={() => toggle(d.id)} />
      ))}
      {!list.length ? <Text style={ui.help}>No vehicles in this account.</Text> : null}
      {message ? <Text style={[ui.help, { marginTop: 6 }]}>{message}</Text> : null}
    </Card>
  );
}

// Road alerts settings of the account (user attributes xm.road.*), saved like xm.voice.
export default function RoadAlerts({ user, setUser, devices, admin }) {
  const a = user?.attributes || {};
  const offText = a['xm.road.off'];
  const off = useMemo(() => new Set(listOf(offText)), [offText]);
  const camera = a['xm.road.camera'] || 'smart';
  const first = Number(a['xm.road.first'] || 3);
  const lead = Number(a['xm.road.lead'] || 45);
  const quiet = a['xm.road.quiet'] || '';
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [testNote, setTestNote] = useState({ group: '', text: '' });
  const [cars, setCars] = useState([]);
  const [driver, setDriver] = useState(false);

  useEffect(() => {
    loadDriverMode().then(setDriver);
  }, []);

  const save = async (changes) => {
    setBusy(true);
    setMessage('');
    try {
      const attributes = { ...user.attributes };
      Object.entries(changes).forEach(([key, value]) => {
        if (value === '' || value == null) delete attributes[key];
        else attributes[key] = value;
      });
      setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setBusy(false);
    }
  };
  const setFeature = (key, on) => {
    const next = new Set(off);
    if (on) next.delete(key);
    else next.add(key);
    save({ 'xm.road.off': [...next].join(',') });
  };

  const vehicleIds = Object.keys(devices || {}).map(Number);
  const test = async (group) => {
    const deviceId = group.owner ? vehicleIds[0] : cars[0] ?? vehicleIds[0];
    const note = (text) => setTestNote({ group: group.key, text });
    if (deviceId == null) {
      note('No vehicle to test with.');
      return;
    }
    note('Sending a test alert to your phones…');
    try {
      await roadApi.test(deviceId, group.items[0].key);
      note(`Test sent: "${group.items[0].label}". It is spoken in a few seconds.`);
    } catch (error) {
      note(`Test failed: ${error?.message || 'try again'}`);
    }
  };

  const quietOptions = (QUIET.includes(quiet) ? QUIET : [...QUIET, quiet]).map((q) => ({ value: q, label: q ? q.replace('-', ':00 to ') + ':00' : 'None' }));

  return (
    <>
      <RoadCars user={user} devices={devices} onChange={setCars} />
      <Card
        title="Road alerts"
        subtitle={
          Platform.OS === 'ios'
            ? 'Safe City cameras, speed limits, police checks and more, spoken on the phones that drive the car. On iPhone they are spoken while XMart Track is open.'
            : 'Safe City cameras, speed limits, police checks and more, spoken on the phones that drive the car (also when the app is closed).'
        }
      >
        <Text style={ui.label}>Camera alerts</Text>
        <Chips options={CAMERA_MODES} value={camera} onChange={(value) => save({ 'xm.road.camera': value })} />
        <Text style={ui.help}>Smart: the first cameras of a trip and the important ones, then only when you are too fast.</Text>

        <Text style={[ui.label, { marginTop: 10 }]}>Camera alerts per trip</Text>
        <Chips options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} value={first} onChange={(value) => save({ 'xm.road.first': String(value) })} />
        <Text style={ui.help}>After this many camera alerts in one trip, Smart mode goes quiet (over speed is always told).</Text>

        <Text style={[ui.label, { marginTop: 10 }]}>Warning time</Text>
        <Chips options={[30, 45, 60].map((n) => ({ value: n, label: `${n} s` }))} value={lead} onChange={(value) => save({ 'xm.road.lead': String(value) })} />
        <Text style={ui.help}>How many seconds before a camera the voice warns you.</Text>

        {LOCATION_FEATURES && <View style={{ marginTop: 6 }}>
          <SwitchRow
            label="Driver mode (use this phone's GPS while the app is open)"
            value={driver}
            onValueChange={async (on) => {
              setDriver(on);
              await saveDriverMode(on);
            }}
          />
          <Text style={ui.help}>
            {driver && cars.length !== 1
              ? 'Tick exactly one car above under "I drive this car" for driver mode.'
              : 'More exact timing when the tracker sends slowly. Works only while XMart Track is open on the screen.'}
          </Text>
        </View>}
        {message ? <Text style={[ui.help, { marginTop: 6 }]}>{message}</Text> : null}
      </Card>

      {ROAD_GROUPS.map((group) => (
        <Card key={group.key} title={group.title} subtitle={group.owner ? 'Spoken for the vehicles chosen under My vehicles (also when you are not in the car).' : undefined}>
          {group.items.map((item) => (
            <SwitchRow
              key={item.key}
              label={item.label}
              value={!off.has(item.key) && !(item.key === 'camera' && camera === 'off')}
              onValueChange={(on) => setFeature(item.key, on)}
              disabled={busy || (item.key === 'camera' && camera === 'off')}
            />
          ))}
          {group.owner ? (
            <>
              <Text style={[ui.label, { marginTop: 10 }]}>Quiet hours</Text>
              <Chips options={quietOptions} value={quiet} onChange={(value) => save({ 'xm.road.quiet': value })} />
              <Text style={ui.help}>No owner reports are spoken in these hours.</Text>
            </>
          ) : null}
          <Button title="Test" icon="volume-up" outline onPress={() => test(group)} style={{ marginTop: 8 }} />
          {testNote.group === group.key ? <Text style={[ui.help, { marginTop: 6 }]}>{testNote.text}</Text> : null}
        </Card>
      ))}

      {admin ? (
        <Card title="Road data (admin)" subtitle="Cameras, police reports, road closed / fog messages and the server settings for all accounts.">
          <Button title="Open road data" icon="admin-panel-settings" onPress={() => router.push('/road-admin')} />
        </Card>
      ) : null}
    </>
  );
}
