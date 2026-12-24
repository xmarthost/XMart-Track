import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, pkDate } from '../state/status';
import { monthKm } from '../state/prefetch';

const pad = (n) => String(n).padStart(2, '0');
// days are Pakistan days, whatever the phone's own time zone
export const pkDayKey = (time) => {
  const d = pkDate(time);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const pkDayStart = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - 5 * 3600000);
};
const WEEK = ['Sun.', 'Mon.', 'Tue.', 'Wed.', 'Thu.', 'Fri.', 'Sat.'];
const TRACK_KM = 0.1; // a day counts as "has track" when the vehicle drove at least 100 m

// Like WanWay: a month calendar for the playback, days without a track in grey; OK opens that day.
export default function PlaybackCalendar({ visible, deviceId, value, onPick, onClose }) {
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState(value.slice(0, 7));
  const [chosen, setChosen] = useState(value);
  const [tracks, setTracks] = useState(null); // Map day key -> km driven, null while loading

  useEffect(() => {
    if (visible) {
      setChosen(value);
      setMonth(value.slice(0, 7));
    }
  }, [visible, value]);

  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    setTracks(null);
    monthKm(deviceId, month)
      .then((days) => alive && setTracks(days))
      .catch(() => alive && setTracks(new Map([['?', 0]])));
    return () => {
      alive = false;
    };
  }, [visible, month, deviceId]);

  const [y, m] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = pkDayKey(Date.now());
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const shift = (n) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  };
  const unknown = tracks?.has('?');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.head}>
          <Pressable style={styles.arrow} onPress={() => shift(-1)} hitSlop={8}>
            <MaterialIcons name="chevron-left" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.month}>{`${y}.${pad(m)}`}</Text>
          <Pressable style={styles.arrow} onPress={() => shift(1)} disabled={month >= today.slice(0, 7)} hitSlop={8}>
            <MaterialIcons name="chevron-right" size={26} color={month >= today.slice(0, 7) ? colors.border : colors.text} />
          </Pressable>
        </View>
        <View style={styles.noteRow}>
          <Text style={styles.note}>{unknown ? 'Could not check which days have a track' : 'Small number = km driven that day. Gray = no track'}</Text>
          {tracks == null && <ActivityIndicator size="small" color={colors.teal} />}
        </View>
        <View style={styles.grid}>
          {WEEK.map((w) => (
            <Text key={w} style={styles.week}>{w}</Text>
          ))}
          {cells.map((day, i) => {
            if (!day) return <View key={`e${i}`} style={styles.cell} />;
            const key = `${month}-${pad(day)}`;
            const future = key > today;
            const km = tracks?.get(key) || 0;
            const has = unknown || km >= TRACK_KM;
            const active = key === chosen;
            return (
              <Pressable key={key} style={styles.cell} disabled={future} onPress={() => setChosen(key)}>
                <View style={[styles.dayBox, active && styles.dayActive]}>
                  <Text style={[styles.day, !has && styles.dayGrey, active && { color: '#FFF' }]}>{day}</Text>
                  {km >= TRACK_KM && (
                    <Text style={[styles.km, active && { color: '#DCE9FF' }]} numberOfLines={1}>
                      {km < 10 ? km.toFixed(1) : Math.round(km)}
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Pressable style={styles.ok} onPress={() => onPick(chosen)}>
          <Text style={styles.okText}>OK</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0006' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center' },
  month: { fontSize: 18, fontWeight: '800', color: colors.text },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginBottom: 6 },
  note: { color: colors.muted, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: `${100 / 7}%`, textAlign: 'center', color: colors.muted, paddingVertical: 8, fontSize: 13 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 5 },
  dayBox: { width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  km: { fontSize: 10, lineHeight: 12, color: '#7A8699', fontWeight: '600', marginTop: 1 },
  dayActive: { backgroundColor: '#1677FF' },
  day: { fontSize: 16, fontWeight: '700', color: colors.text },
  dayGrey: { color: '#C4CAD3', fontWeight: '500' },
  ok: { marginTop: 14, backgroundColor: '#1677FF', borderRadius: 8, paddingVertical: 14, alignItems: 'center' },
  okText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
