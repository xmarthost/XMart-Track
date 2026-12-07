import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson } from '../../../api/server';
import { useApp } from '../../../state/AppState';
import { colors, formatDateTime } from '../../../state/status';
import { lastLogId, logsUrl, replyFor } from '../../../state/commandLog';
import { Button } from '../../../components/ui';
import { commandGroups, commandKey, isMicodus, trackerName } from '../../../state/trackerCommands';
import { rightsOf } from '../../../state/role';


export default function Commands() {
  const { id, cmd } = useLocalSearchParams();
  const deviceId = Number(id);
  const { deviceById, positionOf, user } = useApp();
  const rights = rightsOf(user);
  const insets = useSafeAreaInsets();
  const device = deviceById(deviceId);
  const [selected, setSelected] = useState(null);
  const [values, setValues] = useState({});
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState(null);
  const [waiting, setWaiting] = useState(null); // { label, since } while the tracker has not answered
  const [reply, setReply] = useState(null); // { label, text, time } or { label, none: true }
  const [copied, setCopied] = useState(false);
  const poll = useRef(null);
  const [supported, setSupported] = useState(null); // command types the server can send to this tracker
  const position = positionOf(deviceId);
  // only the command groups the dealer allows this customer (Rights)
  const groups = commandGroups(device, position)
    .filter((g) => rights.commandGroup(g.category))
    .map((g) => ({ ...g, items: g.items.filter((i) => rights.fuelCut || !i.danger) }))
    .filter((g) => g.items.length);

  useEffect(() => {
    api(`api/commands/types?deviceId=${deviceId}`)
      .then((list) => setSupported(new Set(list.map((t) => t.type))))
      .catch(() => setSupported(null));
  }, [deviceId]);
  const isSupported = (item) => !item.type || !supported || supported.has(item.type);

  // after a command is sent: wait on this screen until the tracker answers (like other tracking
  // apps), then show the answer with Copy / Share. No answer in 90 s: it will be in Command Logs.
  useEffect(() => {
    if (!waiting) return undefined;
    let stopped = false;
    const check = async () => {
      if (stopped) return;
      try {
        const found = replyFor(await api(logsUrl(deviceId, 10)), waiting.afterId);
        if (found && !stopped) {
          setWaiting(null);
          setCopied(false);
          setReply({ label: waiting.label, text: found.response, time: found.responseTime });
          return;
        }
      } catch {
        // keep waiting
      }
      if (Date.now() - waiting.since > 90000) {
        setWaiting(null);
        setReply({ label: waiting.label, none: true });
        return;
      }
      poll.current = setTimeout(check, 2000);
    };
    poll.current = setTimeout(check, 1500);
    return () => {
      stopped = true;
      clearTimeout(poll.current);
    };
  }, [waiting, deviceId]);

  const open = (item) => {
    if (!isSupported(item)) {
      setMessage(null);
      Alert.alert(item.label, 'Not supported by this tracker.');
      return;
    }
    setValues(Object.fromEntries((item.fields || []).map((f) => [f.key, f.initial || ''])));
    setMessage(null);
    setSelected(item);
  };

  // the More page opens one command directly: /device/1/commands?cmd=vibration-alarm-on
  useEffect(() => {
    if (!cmd || !device) return;
    const item = groups.flatMap((g) => g.items).find((i) => commandKey(i) === cmd);
    if (item) open(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd, Boolean(device), isMicodus(device, position)]);

  const text = selected?.build
    ? selected.build(values)
    : selected?.data
      ? (selected.fields || []).reduce((t, f) => t.replace(`{${f.key}}`, (values[f.key] || '').trim()), selected.data)
      : null;

  const problem = (() => {
    if (!selected) return null;
    const empty = (selected.fields || []).find((f) => !f.optional && !(values[f.key] || '').trim());
    if (empty) return `Enter ${empty.label.toLowerCase()}`;
    const bad = (selected.fields || []).find((f) => {
      if (!f.numeric && !f.decimal) return false;
      const raw = (values[f.key] || '').trim();
      if (!raw && f.optional) return false;
      const n = Number(raw);
      if (f.decimal ? !Number.isFinite(n) : !Number.isInteger(n)) return true;
      return n < (f.min ?? 5) || n > (f.max ?? 18000);
    });
    if (bad) return `${bad.label}: ${bad.decimal ? 'a number' : 'a whole number'} from ${bad.min ?? 5} to ${bad.max ?? 18000}`;
    return selected.check ? selected.check(values) : null;
  })();

  const sendGprs = async () => {
    setSending(true);
    try {
      const body = selected.type
        ? { deviceId, type: selected.type, attributes: {} }
        : { deviceId, type: 'custom', attributes: { data: text } };
      const since = Date.now();
      const afterId = lastLogId(await api(logsUrl(deviceId, 1)).catch(() => []));
      await apiJson(`api/commands/send?label=${encodeURIComponent(selected.label)}`, 'POST', body);
      setSelected(null);
      setWaiting({ label: selected.label, since, afterId, offline: device?.status !== 'online' });
    } catch (error) {
      setMessage({ ok: false, text: String(error.message || error) });
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable hitSlop={12} onPress={() => router.push(`/device/${deviceId}/command-logs`)} style={{ paddingHorizontal: 6 }}>
              <MaterialIcons name="receipt-long" size={26} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 32 + insets.bottom }}>
        <View style={styles.deviceRow}>
          <View style={[styles.dot, { backgroundColor: device?.status === 'online' ? colors.moving : colors.inactive }]} />
          <Text style={styles.subtitle}>{`${device?.name || ''} • ${device?.status === 'online' ? 'Online' : 'Offline'}${` • ${trackerName(device, position)}`}`}</Text>
        </View>
        {!rights.commands && (
          <View style={styles.group}>
            <Text style={styles.groupTitle}>Commands are off</Text>
            <Text style={styles.empty}>Your dealer has switched off sending commands for this account.</Text>
          </View>
        )}
        {rights.commands && groups.map((group) => (
          <View key={group.title} style={styles.group}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            {group.items.map((item, index) => (
              <Pressable
                key={item.label}
                style={[styles.item, index === group.items.length - 1 && { borderBottomWidth: 0 }]}
                onPress={() => open(item)}
                android_ripple={{ color: colors.border }}
              >
                <View style={[styles.itemIcon, { backgroundColor: !isSupported(item) ? colors.inactive : item.danger ? colors.offline : colors.teal }]}>
                  <MaterialIcons name={item.icon} size={20} color="#FFF" />
                </View>
                <View style={{ flex: 1, opacity: isSupported(item) ? 1 : 0.5 }}>
                  <Text style={[styles.itemText, item.danger && { color: colors.offline }]}>{item.label}</Text>
                  {!isSupported(item) ? (
                    <Text style={styles.itemCode}>Not supported by this tracker</Text>
                  ) : item.data && !item.fields ? (
                    <Text style={styles.itemCode}>{item.data}</Text>
                  ) : null}
                </View>
                <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>

      <Modal visible={Boolean(selected)} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.backdrop} onPress={() => setSelected(null)} />
          {selected && (
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
              <View style={styles.grabber} />
              <Text style={[styles.sheetTitle, selected.danger && { color: colors.offline }]}>{selected.label}</Text>
              {selected.danger && (
                <Text style={styles.warning}>Stops the engine. Use only when the vehicle is safe to stop.</Text>
              )}
              {(selected.fields || []).map((field, index) => (
                <View key={field.key} style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>{field.label}</Text>
                  <TextInput
                    style={styles.input}
                    autoFocus={index === 0}
                    keyboardType={field.numeric ? 'number-pad' : field.decimal ? 'decimal-pad' : field.phone ? 'phone-pad' : 'default'}
                    autoCapitalize="none"
                    value={values[field.key] ?? ''}
                    onChangeText={(value) => setValues({ ...values, [field.key]: value })}
                    placeholder={field.label}
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              ))}
              {text ? (
                <>
                  <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Command</Text>
                  <Text style={styles.code}>{text}</Text>
                </>
              ) : null}
              {selected.note ? <Text style={styles.note}>{selected.note}</Text> : null}
              {problem ? <Text style={[styles.note, { color: colors.offline }]}>{problem}</Text> : null}
              {message ? (
                <Text style={[styles.result, { color: message.ok ? colors.moving : colors.offline }]}>{message.text}</Text>
              ) : null}
              <View style={styles.buttons}>
                <Button
                  title={message?.ok ? 'Send again' : 'Send'}
                  icon="send"
                  color={selected.danger ? colors.offline : colors.teal}
                  style={{ flex: 1 }}
                  loading={sending}
                  disabled={Boolean(problem)}
                  onPress={sendGprs}
                />
                {text && device?.phone ? (
                  <Button
                    title="By SMS"
                    icon="sms"
                    outline
                    style={{ flex: 1 }}
                    disabled={Boolean(problem)}
                    onPress={() => Linking.openURL(`sms:${device.phone}?body=${encodeURIComponent(text)}`)}
                  />
                ) : null}
              </View>
              <Button title="Close" outline color={colors.muted} style={{ marginTop: 8 }} onPress={() => setSelected(null)} />
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={Boolean(waiting)} transparent animationType="fade" onRequestClose={() => setWaiting(null)}>
        <View style={styles.center}>
          <View style={styles.wait}>
            <ActivityIndicator size="large" color="#FFF" />
            <Text style={styles.waitTitle}>{waiting?.label}</Text>
            <Text style={styles.waitText}>
              {waiting?.offline
                ? 'Tracker is offline. The command is sent when it connects, please wait…'
                : 'The command has been sent, please wait for the tracker to reply…'}
            </Text>
            <Pressable hitSlop={10} onPress={() => setWaiting(null)}>
              <Text style={styles.waitHide}>Hide (the reply goes to Command Logs)</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(reply)} transparent animationType="fade" onRequestClose={() => setReply(null)}>
        <View style={[styles.center, { backgroundColor: 'rgba(15,23,42,0.45)' }]}>
          <View style={styles.answer}>
            <Text style={styles.answerTitle}>{reply?.label}</Text>
            {reply?.none ? (
              <Text style={styles.answerNote}>
                No reply from the tracker yet. When it answers, the reply is saved in Command Logs.
              </Text>
            ) : (
              <>
                <ScrollView style={{ maxHeight: 260 }}>
                  <Text selectable style={styles.answerText}>{reply?.text}</Text>
                </ScrollView>
                <Text style={styles.answerTime}>{formatDateTime(reply?.time)}</Text>
                <View style={styles.answerTools}>
                  <Pressable
                    style={styles.tool}
                    onPress={async () => {
                      await Clipboard.setStringAsync(reply?.text || '');
                      setCopied(true);
                    }}
                  >
                    <MaterialIcons name={copied ? 'check' : 'content-copy'} size={16} color={colors.teal} />
                    <Text style={styles.toolText}>{copied ? 'Copied' : 'Copy'}</Text>
                  </Pressable>
                  <Pressable
                    style={styles.tool}
                    onPress={() => Share.share({ message: `${device?.name || ''} • ${reply?.label}\n${reply?.text}` }).catch(() => {})}
                  >
                    <MaterialIcons name="share" size={16} color={colors.teal} />
                    <Text style={styles.toolText}>Share</Text>
                  </Pressable>
                </View>
              </>
            )}
            <View style={styles.answerButtons}>
              <Pressable
                style={styles.answerLink}
                onPress={() => {
                  setReply(null);
                  router.push(`/device/${deviceId}/command-logs`);
                }}
              >
                <Text style={styles.answerLinkText}>Command Logs</Text>
              </Pressable>
              <Pressable style={styles.answerOk} onPress={() => setReply(null)}>
                <Text style={styles.answerOkText}>Confirm</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  deviceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  subtitle: { color: colors.muted, fontWeight: '600' },
  group: { backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', paddingBottom: 2 },
  groupTitle: { fontSize: 16, fontWeight: '800', color: colors.text, margin: 14, marginBottom: 6, paddingLeft: 8, borderLeftWidth: 3, borderLeftColor: colors.teal },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.background },
  itemIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  itemText: { fontSize: 15, fontWeight: '600', color: colors.text },
  itemCode: { fontSize: 12, color: '#94A3B8', fontFamily: 'monospace', marginTop: 2 },
  empty: { color: colors.muted, paddingHorizontal: 16, paddingBottom: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  wait: { backgroundColor: 'rgba(30,41,59,0.94)', borderRadius: 18, paddingVertical: 22, paddingHorizontal: 20, alignItems: 'center', gap: 10, maxWidth: 340 },
  waitTitle: { color: '#FFF', fontWeight: '800', fontSize: 16 },
  waitText: { color: '#E2E8F0', textAlign: 'center', fontSize: 14, lineHeight: 20 },
  waitHide: { color: '#94A3B8', fontSize: 12, marginTop: 4, textDecorationLine: 'underline' },
  answer: { backgroundColor: colors.card, borderRadius: 18, padding: 20, width: '100%', maxWidth: 380 },
  answerTitle: { fontSize: 17, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 12 },
  answerText: { fontSize: 14, lineHeight: 21, color: colors.text, fontFamily: 'monospace' },
  answerNote: { fontSize: 14, lineHeight: 21, color: colors.muted, textAlign: 'center' },
  answerTime: { fontSize: 12, color: colors.muted, marginTop: 8 },
  answerTools: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  toolText: { fontSize: 12, fontWeight: '700', color: colors.teal },
  answerButtons: { flexDirection: 'row', gap: 10, marginTop: 16 },
  answerLink: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  answerLinkText: { color: colors.text, fontWeight: '700' },
  answerOk: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, backgroundColor: colors.teal },
  answerOkText: { color: '#FFF', fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, paddingBottom: 26 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  warning: { marginTop: 8, padding: 10, borderRadius: 10, backgroundColor: '#FEE2E2', color: colors.offline, fontWeight: '600' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.muted, marginBottom: 5 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: colors.text },
  code: { fontFamily: 'monospace', fontWeight: '700', fontSize: 15, color: colors.text, backgroundColor: colors.subtle, borderRadius: 8, padding: 10 },
  note: { marginTop: 10, fontSize: 13, color: colors.muted },
  result: { marginTop: 10, fontSize: 14, fontWeight: '700' },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 16 },
});
