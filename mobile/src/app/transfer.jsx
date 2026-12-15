import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, ui, useContentStyle } from '../components/ui';
import { CustomerField } from '../components/ParentPicker';

const daysLeft = (time) => (time ? (new Date(time).getTime() - Date.now()) / 864e5 : null);
// IMEIs typed or pasted: separated by commas, spaces or new lines; 12 or 15 digits
const imeisOf = (text) =>
  String(text || '')
    .split(/[\s,;]+/)
    .map((x) => x.replace(/\D/g, ''))
    .filter(Boolean);

// Transfer Device (like WanWay): choose the customer (or sub-customer), then the vehicles, by IMEI
// (typed, pasted or scanned from the code on the tracker) or from the list, and press OK.
export default function Transfer() {
  const contentStyle = useContentStyle();
  const { user, devices: own, refresh } = useApp();
  const params = useLocalSearchParams();
  const [data, setData] = useState(null);
  const [target, setTarget] = useState(params.customer ? Number(params.customer) : 0);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState([]); // vehicle ids chosen from the list
  const [listOpen, setListOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('api/xmart/dealer', { timeout: 30000 })
      .then(setData)
      .catch((e) => Alert.alert('Transfer', String(e.message || e)));
  }, []);

  const customers = (data?.customers || []).filter((c) => !c.disabled);
  const vehicles = (data?.vehicles || []).map((v) => ({ ...v, status: own[v.id]?.status || v.status }));
  const nameOf = (id) => customers.find((c) => c.id === id)?.name;
  const typed = imeisOf(text);
  const bad = typed.filter((x) => x.length !== 12 && x.length !== 15);
  const count = new Set([...picked, ...typed]).size;

  const submit = async () => {
    if (!typed.length && !picked.length) {
      Alert.alert('Transfer', 'Type or scan an IMEI, or choose vehicles with Select device.');
      return;
    }
    if (bad.length) {
      Alert.alert('Transfer', `IMEI must be 12 or 15 digits: ${bad.join(', ')}`);
      return;
    }
    setSaving(true);
    try {
      const result = await apiJson('api/xmart/dealer/transfer', 'POST', { userId: target || user.id, deviceIds: picked, imeis: typed });
      const to = target ? nameOf(target) : 'my account (stock)';
      const lines = [`${result.moved.length} device${result.moved.length === 1 ? '' : 's'} transferred to ${to}.`];
      if (result.notFound.length) lines.push(`Not found on your account: ${result.notFound.join(', ')}`);
      Alert.alert(result.moved.length ? 'Success' : 'Transfer', lines.join('\n\n'));
      if (result.moved.length) {
        setText('');
        setPicked([]);
        refresh().catch(() => {});
        api('api/xmart/dealer', { timeout: 30000 }).then(setData).catch(() => {});
      }
    } catch (e) {
      Alert.alert('Transfer failed', String(e.message || e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Transfer Device' }} />
      <Card title="Customer" subtitle="The vehicles go to this customer or sub-customer.">
        <CustomerField
          me={user}
          meName="My account (stock)"
          meText="Take the vehicles back from customers"
          title="Transfer to"
          customers={customers}
          value={target}
          onChange={setTarget}
        />
      </Card>
      <Card title="Devices">
        <TextInput
          style={styles.imeiBox}
          value={text}
          onChangeText={setText}
          multiline
          keyboardType="numbers-and-punctuation"
          placeholder="Input the complete IMEI number, separated by commas, spaces or new lines. IMEI length is 12 or 15 digits."
          placeholderTextColor={colors.muted}
          textAlignVertical="top"
        />
        {bad.length ? <Text style={styles.warn}>{`Not 12 or 15 digits: ${bad.join(', ')}`}</Text> : null}
        <View style={styles.row}>
          <Pressable style={styles.link} onPress={() => setListOpen(true)} hitSlop={6}>
            <MaterialIcons name="add" size={20} color={colors.teal} />
            <Text style={styles.linkText}>Select device</Text>
          </Pressable>
          <Pressable style={styles.scan} onPress={() => setScanOpen(true)} hitSlop={8}>
            <MaterialIcons name="qr-code-scanner" size={26} color={colors.teal} />
          </Pressable>
        </View>
        {picked.length > 0 && (
          <View style={styles.chips}>
            {picked.map((id) => {
              const v = vehicles.find((x) => x.id === id);
              return (
                <Pressable key={id} style={styles.chip} onPress={() => setPicked(picked.filter((x) => x !== id))}>
                  <Text style={styles.chipText} numberOfLines={1}>{v?.name || id}</Text>
                  <MaterialIcons name="close" size={14} color={colors.muted} />
                </Pressable>
              );
            })}
          </View>
        )}
      </Card>
      <Button title={count ? `OK (${count})` : 'OK'} icon="swap-horiz" loading={saving} onPress={submit} />
      <Text style={[ui.help, { textAlign: 'center', marginTop: 8 }]}>The vehicles leave their old customer; you keep them on your account.</Text>

      {listOpen && (
        <DeviceList
          vehicles={vehicles}
          nameOf={nameOf}
          initial={picked}
          onClose={() => setListOpen(false)}
          onDone={(ids) => {
            setPicked(ids);
            setListOpen(false);
          }}
        />
      )}
      {scanOpen && (
        <Scanner
          onClose={() => setScanOpen(false)}
          onCode={(code) => {
            const imei = imeisOf(code).find((x) => x.length >= 12) || imeisOf(code)[0];
            if (imei && !typed.includes(imei)) setText((t) => (t.trim() ? `${t.trim()}\n${imei}` : imei));
            setScanOpen(false);
          }}
        />
      )}
    </ScrollView>
  );
}

const TABS = [
  ['all', 'All'],
  ['online', 'Online'],
  ['offline', 'Offline'],
  ['expired', 'Expired'],
];

// "Select device": all vehicles (with sub-customers'), search by name or IMEI, tick and OK
function DeviceList({ vehicles, nameOf, initial, onClose, onDone }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const [chosen, setChosen] = useState(initial);
  const stateOf = (v) => ((daysLeft(v.expirationTime) ?? 1) < 0 ? 'expired' : v.status === 'online' ? 'online' : 'offline');
  const counts = useMemo(() => {
    const c = { all: vehicles.length, online: 0, offline: 0, expired: 0 };
    vehicles.forEach((v) => {
      c[stateOf(v)] += 1;
    });
    return c;
  }, [vehicles]);
  const q = query.trim().toLowerCase();
  const rows = vehicles
    .filter((v) => tab === 'all' || stateOf(v) === tab)
    .filter((v) => !q || `${v.name} ${v.uniqueId}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const toggle = (id) => setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.listRoot, { paddingTop: insets.top }]}>
        <View style={styles.listHeader}>
          <Pressable onPress={onClose} hitSlop={10}>
            <MaterialIcons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.listTitle}>Select device</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.search}>
          <MaterialIcons name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search device name / IMEI (incl. sub)"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
          />
        </View>
        <View style={styles.tabs}>
          {TABS.map(([key, label]) => (
            <Pressable key={key} style={[styles.tab, tab === key && styles.tabOn]} onPress={() => setTab(key)}>
              <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{`${label}(${counts[key]})`}</Text>
            </Pressable>
          ))}
        </View>
        <FlatList
          data={rows}
          keyExtractor={(v) => String(v.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const on = chosen.includes(item.id);
            const state = stateOf(item);
            const owners = item.customerIds.map(nameOf).filter(Boolean).join(', ');
            return (
              <Pressable style={styles.devRow} onPress={() => toggle(item.id)}>
                <MaterialIcons name={on ? 'check-circle' : 'radio-button-unchecked'} size={24} color={on ? colors.teal : '#CBD5E1'} />
                <MaterialIcons name="directions-car" size={26} color={state === 'online' ? '#16A34A' : state === 'expired' ? '#DC2626' : '#94A3B8'} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.devName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.devState}>{state === 'online' ? 'Online' : state === 'expired' ? 'Expired' : 'Offline'}</Text>
                  </View>
                  <Text style={styles.devSub} numberOfLines={1}>{`IMEI: ${item.uniqueId}${owners ? ` • ${owners}` : ''}`}</Text>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={<Text style={styles.empty}>No device</Text>}
        />
        <View style={[styles.listFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <Text style={styles.footerText}>{`Device selected: ${chosen.length}`}</Text>
          <Pressable style={styles.okButton} onPress={() => onDone(chosen)}>
            <Text style={styles.okText}>OK</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// the camera reads the QR code / barcode printed on the tracker (its IMEI)
function Scanner({ onClose, onCode }) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false);
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'datamatrix', 'pdf417'] }}
            onBarcodeScanned={({ data }) => {
              if (done.current || !data) return;
              done.current = true;
              onCode(data);
            }}
          />
        ) : (
          <View style={styles.noCamera}>
            <Text style={styles.noCameraText}>Allow the camera to scan the IMEI code on the tracker.</Text>
            <Button title="Allow camera" icon="photo-camera" onPress={requestPermission} />
          </View>
        )}
        <View pointerEvents="none" style={styles.frame} />
        <Text style={[styles.scanHint, { bottom: Math.max(insets.bottom, 16) + 70 }]}>Point the camera at the IMEI code on the tracker</Text>
        <Pressable style={[styles.scanClose, { top: insets.top + 12 }]} onPress={onClose} hitSlop={10}>
          <MaterialIcons name="close" size={28} color="#FFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  imeiBox: { minHeight: 110, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, fontSize: 15, color: colors.text, backgroundColor: colors.card },
  warn: { color: '#DC2626', fontSize: 12, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { color: colors.teal, fontWeight: '700', fontSize: 15 },
  scan: { padding: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.subtle, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, maxWidth: '100%' },
  chipText: { fontSize: 13, color: colors.text, fontWeight: '600' },
  listRoot: { flex: 1, backgroundColor: colors.background },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.card },
  listTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 12, marginHorizontal: 12, marginTop: 10, paddingHorizontal: 12, height: 44 },
  searchInput: { flex: 1, fontSize: 15, color: colors.text },
  tabs: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8, backgroundColor: colors.card },
  tabOn: { backgroundColor: colors.teal },
  tabText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  tabTextOn: { color: '#FFF' },
  devRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.background },
  devName: { fontSize: 15, fontWeight: '700', color: colors.text, flexShrink: 1 },
  devState: { fontSize: 12, color: colors.muted },
  devSub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 30 },
  listFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  footerText: { fontSize: 14, color: colors.muted },
  okButton: { backgroundColor: colors.teal, borderRadius: 22, paddingHorizontal: 28, paddingVertical: 10 },
  okText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  noCamera: { flex: 1, justifyContent: 'center', padding: 24, gap: 16 },
  noCameraText: { color: '#FFF', fontSize: 16, textAlign: 'center' },
  frame: { position: 'absolute', top: '30%', left: '12%', right: '12%', height: '28%', borderWidth: 3, borderColor: '#FFFFFFCC', borderRadius: 16 },
  scanHint: { position: 'absolute', left: 20, right: 20, color: '#FFF', textAlign: 'center', fontSize: 15, fontWeight: '600' },
  scanClose: { position: 'absolute', right: 16 },
});
