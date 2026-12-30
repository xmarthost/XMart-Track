import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { loadAlertCars, loadVoiceCars, saveAlertCars, saveVoiceCars } from '../state/snapshot';
import { syncAlertCars, syncVoiceCars } from '../state/push';
import { Button, Card, ui } from './ui';

// "My vehicles": which vehicles THIS phone speaks voice alerts for. Saved on the phone only, so family members
// who share one login each choose their own cars. Nothing chosen = all vehicles.
// kind "alerts": the same picker for push notifications (ACC on/off, alarms...) in Notification Settings; the
// server keeps the choice for this phone and sends it only those vehicles' notifications.
const KINDS = {
  voice: {
    load: loadVoiceCars,
    save: async (user, ids) => {
      await saveVoiceCars(user.id, ids);
      syncVoiceCars(user); // iPhone: the server chooses which voice alerts this phone gets
    },
    title: 'My vehicles (this phone)',
    subtitle: 'Choose the cars whose voice alerts you want on this phone. Others using the same login choose their own cars on their phones.',
    all: 'Saved: this phone speaks for all vehicles.',
    some: (n) => `Saved: this phone speaks for ${n} vehicle${n === 1 ? '' : 's'}.`,
  },
  alerts: {
    load: loadAlertCars,
    // the server does the choosing: saved on the phone, then sent; if the server was not told, the old
    // choice comes back so the screen shows what really applies
    save: async (user, ids) => {
      const before = await loadAlertCars(user.id);
      await saveAlertCars(user.id, ids);
      try {
        await syncAlertCars(user);
      } catch (error) {
        await saveAlertCars(user.id, before);
        throw error;
      }
    },
    title: 'Vehicles on this phone',
    subtitle: 'Choose the cars whose notifications (vehicle started / stopped, alarms, geofence) come to this phone. Others using the same login choose their own cars on their phones.',
    all: 'Saved: this phone gets notifications of all vehicles.',
    some: (n) => `Saved: this phone gets notifications of ${n} vehicle${n === 1 ? '' : 's'} only.`,
  },
};

export default function VoiceCars({ user, devices, kind = 'voice' }) {
  const setup = KINDS[kind] || KINDS.voice;
  const list = useMemo(
    () => Object.values(devices || {}).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [devices],
  );
  const [saved, setSaved] = useState(null); // null = all
  const [picked, setPicked] = useState(new Set());
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    setup.load(user.id).then((ids) => {
      setSaved(ids);
      setPicked(new Set(ids || list.map((d) => d.id)));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const names = saved === null
    ? 'All vehicles'
    : saved.length === 0
      ? 'No vehicle'
      : saved.map((id) => devices?.[id]?.name).filter(Boolean).join(', ') || `${saved.length} vehicles`;
  const shown = list.filter((d) => !query || String(d.name).toLowerCase().includes(query.toLowerCase()));
  const allPicked = list.length > 0 && list.every((d) => picked.has(d.id));

  const toggle = (id) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };

  const save = async () => {
    const ids = allPicked ? null : [...picked];
    if (ids !== null && ids.length === 0) {
      setMessage('Choose at least one vehicle.');
      return;
    }
    try {
      await setup.save(user, ids);
      setSaved(ids);
      setOpen(false);
      setMessage(ids === null ? setup.all : setup.some(ids.length));
    } catch {
      setMessage('Not saved, check the internet and try again.');
    }
  };

  const Row = ({ checked, label, onPress, bold }) => (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 }}>
      <MaterialIcons name={checked ? 'check-box' : 'check-box-outline-blank'} size={24} color={checked ? colors.teal : colors.muted} />
      <Text style={{ flex: 1, fontSize: 15, color: colors.text, fontWeight: bold ? '700' : '400' }}>{label}</Text>
    </Pressable>
  );

  return (
    <Card
      title={setup.title}
      subtitle={setup.subtitle}
    >
      <Pressable
        onPress={() => setOpen(!open)}
        style={[ui.input, { flexDirection: 'row', alignItems: 'center' }]}
        accessibilityLabel="Choose vehicles"
      >
        <MaterialIcons name="directions-car" size={20} color={colors.teal} />
        <Text style={{ flex: 1, marginLeft: 8, color: colors.text }} numberOfLines={2}>{names}</Text>
        <MaterialIcons name={open ? 'expand-less' : 'expand-more'} size={24} color={colors.muted} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 6 }}>
          {list.length > 6 ? (
            <TextInput
              style={[ui.input, { marginBottom: 4 }]}
              placeholder="Search vehicle"
              placeholderTextColor="#94A3B8"
              value={query}
              onChangeText={setQuery}
            />
          ) : null}
          <Row
            checked={allPicked}
            label="All vehicles"
            bold
            onPress={() => setPicked(allPicked ? new Set() : new Set(list.map((d) => d.id)))}
          />
          {shown.map((d) => (
            <Row key={d.id} checked={picked.has(d.id)} label={d.name} onPress={() => toggle(d.id)} />
          ))}
          <Button title="Save" icon="check" onPress={save} style={{ marginTop: 8 }} />
        </View>
      ) : null}
      {message ? <Text style={[ui.help, { marginTop: 6 }]}>{message}</Text> : null}
    </Card>
  );
}
