import { Pressable, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { PREFIX, intlPhone, isPakMobile, prettyPhone } from '../state/phone';
import { ui } from './ui';

// List of "WhatsApp & SMS" numbers. Each row starts with +92; the number is put in the international
// format when the field is left (03001234567 and 3001234567 both become +92 300 1234567).
// value: array of strings as typed; onChange(array)
export default function PhoneList({ label = 'WhatsApp & SMS numbers', value, onChange, help }) {
  const rows = value?.length ? value : [PREFIX];
  const set = (index, text) => onChange(rows.map((it, i) => (i === index ? text : it)));
  const tidy = (index) => {
    const n = intlPhone(rows[index]);
    set(index, n ? prettyPhone(n) : PREFIX);
  };
  const remove = (index) => onChange(rows.filter((_, i) => i !== index));
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={ui.label}>{label}</Text>
      {rows.map((row, index) => {
        const n = intlPhone(row);
        const warn = n && n.replace(/\D/g, '').length >= 12 && !isPakMobile(n);
        return (
          <View key={index} style={{ marginTop: index ? 8 : 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                style={[ui.input, { flex: 1 }]}
                value={row}
                onChangeText={(text) => set(index, text)}
                onFocus={() => !row && set(index, PREFIX)}
                onBlur={() => tidy(index)}
                keyboardType="phone-pad"
                placeholder="+92 300 1234567"
                placeholderTextColor="#94A3B8"
              />
              {(rows.length > 1 || n) && (
                <Pressable hitSlop={8} onPress={() => (rows.length > 1 ? remove(index) : set(index, PREFIX))}>
                  <MaterialIcons name="close" size={22} color={colors.muted} />
                </Pressable>
              )}
            </View>
            {warn && <Text style={[ui.help, { color: '#B45309' }]}>WhatsApp only: SMS go to Pakistani mobile numbers.</Text>}
          </View>
        );
      })}
      <Pressable onPress={() => onChange([...rows, PREFIX])} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
        <MaterialIcons name="add-circle-outline" size={20} color={colors.teal} />
        <Text style={{ color: colors.teal, fontWeight: '700' }}>Add another number</Text>
      </Pressable>
      {help ? <Text style={ui.help}>{help}</Text> : null}
    </View>
  );
}

// rows -> saved value "+923001234567,+923331234567"
export const phonesToSave = (rows) => [...new Set((rows || []).map(intlPhone).filter((n) => n.length > 8))].join(',');
