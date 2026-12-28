import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { loadVoiceCars, saveVoiceCars } from '../state/snapshot';
import { syncVoiceCars } from '../state/push';
import { Button, Card, ui } from './ui';

// "My vehicles": which vehicles THIS phone speaks voice alerts for. Saved on the phone only, so family members
// who share one login each choose their own cars. Nothing chosen = all vehicles.
export default function VoiceCars({ user, devices }) {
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
    loadVoiceCars(user.id).then((ids) => {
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
    try {
      await saveVoiceCars(user.id, ids);
      syncVoiceCars(user); // iPhone: the server chooses which voice alerts this phone gets
      setSaved(ids);
      setOpen(false);
      setMessage(ids === null ? 'Saved: this phone speaks for all vehicles.' : `Saved: this phone speaks for ${ids.length} vehicle${ids.length === 1 ? '' : 's'}.`);
    } catch {
      setMessage('Not saved, try again.');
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
      title="My vehicles (this phone)"
      subtitle="Choose the cars whose voice alerts you want on this phone. Others using the same login choose their own cars on their phones."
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
