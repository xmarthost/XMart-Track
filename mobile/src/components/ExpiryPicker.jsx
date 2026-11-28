import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, formatDateTime, isExpired } from '../state/status';
import { Field, ui } from './ui';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addMonths = (base, months) => {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d;
};

// end of that day, local time
export const expiryFromDate = (text) => {
  if (!text) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text.trim());
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
};

export const expiryText = (time) => {
  if (!time) return 'No expiry';
  const days = Math.ceil((new Date(time).getTime() - Date.now()) / 864e5);
  if (days < 0) return `Expired ${formatDateTime(time, false).slice(0, 10)}`;
  return `${formatDateTime(time, false).slice(0, 10)} (${days} days left)`;
};

export const expiryColor = (time) => {
  if (!time) return colors.muted;
  const days = (new Date(time).getTime() - Date.now()) / 864e5;
  return days < 0 ? colors.offline : days <= 30 ? colors.amber : colors.moving;
};

// Dealer / admin: vehicle expiry with quick buttons (+1 month … +2 years) and a custom date.
// value: ISO time or null; onChange(ISO time | null)
export default function ExpiryPicker({ value, onChange }) {
  const [text, setText] = useState(value ? ymd(new Date(value)) : '');
  const base = value && !isExpired({ expirationTime: value }) ? new Date(value) : new Date();
  const pick = (iso) => {
    setText(iso ? ymd(new Date(iso)) : '');
    onChange(iso);
  };
  const quick = [
    ['+1 month', 1],
    ['+3 months', 3],
    ['+6 months', 6],
    ['+1 year', 12],
    ['+2 years', 24],
  ];
  return (
    <View>
      <Text style={[ui.help, { color: expiryColor(value), fontWeight: '700' }]}>{`Now: ${expiryText(value)}`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
        {quick.map(([label, months]) => (
          <Pressable key={label} onPress={() => pick(expiryFromDate(ymd(addMonths(base, months))))} style={chip}>
            <Text style={chipText}>{label}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => pick(null)} style={chip}>
          <Text style={chipText}>No expiry</Text>
        </Pressable>
      </View>
      <Field
        label="Custom date (YYYY-MM-DD)"
        value={text}
        onChangeText={(t) => {
          setText(t);
          const iso = expiryFromDate(t);
          if (iso !== undefined) onChange(iso);
        }}
        placeholder="2027-06-30"
        keyboardType="numbers-and-punctuation"
      />
    </View>
  );
}

const chip = { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.teal, backgroundColor: colors.card };
const chipText = { color: colors.teal, fontWeight: '700' };
