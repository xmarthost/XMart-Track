import { useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { getBase } from '../api/server';
import { brand } from '../state/brand';
import { colors } from '../state/status';
import { Button } from './ui';

// 8 letters and digits without look-alikes (0/O, 1/l), easy to read out over the phone
export const makePassword = () => {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 8; i += 1) result += chars[Math.floor(Math.random() * chars.length)];
  return result;
};

export const loginText = ({ name, login, password }) =>
  [
    `${brand.name} login for ${name}`,
    `Website: ${getBase()}`,
    `Username: ${login}`,
    `Password: ${password}`,
    `App: search "${brand.name}" or ask your dealer for the app link.`,
  ].join('\n');

// After a new customer account is created: the username and password to copy or send at once.
export default function LoginShare({ created, onClose }) {
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(null);
  const copy = async (what, value) => {
    await Clipboard.setStringAsync(value);
    setCopied(what);
    setTimeout(() => setCopied(null), 1800);
  };
  const Line = ({ label, value, what }) => (
    <View style={styles.line}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value} selectable>{value}</Text>
      </View>
      <Pressable style={styles.copy} onPress={() => copy(what, value)} hitSlop={6}>
        <MaterialIcons name={copied === what ? 'check' : 'content-copy'} size={20} color={colors.teal} />
      </Pressable>
    </View>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { marginBottom: insets.bottom + 16 }]}>
          <View style={styles.okIcon}>
            <MaterialIcons name="check" size={30} color="#FFF" />
          </View>
          <Text style={styles.title}>Account created</Text>
          <Text style={styles.sub}>{`Send these details to ${created.name}.`}</Text>
          <Line label="Username" value={created.login} what="login" />
          <Line label="Password" value={created.password} what="password" />
          <Button
            title={copied === 'all' ? 'Copied' : 'Copy username & password'}
            icon={copied === 'all' ? 'check' : 'content-copy'}
            outline
            style={{ marginTop: 14 }}
            onPress={() => copy('all', loginText(created))}
          />
          <Button
            title="Send to the customer (WhatsApp, SMS …)"
            icon="share"
            style={{ marginTop: 10 }}
            onPress={() => Share.share({ message: loginText(created) }).catch(() => {})}
          />
          <Pressable onPress={onClose} style={{ marginTop: 14, alignSelf: 'center' }} hitSlop={8}>
            <Text style={{ color: colors.teal, fontWeight: '800', fontSize: 15 }}>Done – add vehicles</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 18 },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 20 },
  okIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center', fontSize: 20, fontWeight: '800', color: colors.text, marginTop: 10 },
  sub: { textAlign: 'center', color: colors.muted, marginTop: 4, marginBottom: 10 },
  line: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.subtle, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginTop: 8 },
  label: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  value: { fontSize: 17, color: colors.text, fontWeight: '800', marginTop: 2 },
  copy: { padding: 6 },
});
