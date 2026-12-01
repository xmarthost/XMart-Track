import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { api } from '../api/server';
import { useApp } from '../state/AppState';
import { colors, getState } from '../state/status';
import { isAdmin } from '../state/role';

const digits = (s) => String(s || '').replace(/\D/g, '');

// Dealer / admin: which vehicles Monitor shows — own, every customer's, or one customer's. Search by
// name, username, email or phone; each customer shows online / total vehicles (like WanWay / WhatsGPS).
export default function CustomerPicker({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const { user, devices, positions, fleet, fleetMode, setFleetMode, loadFleet } = useApp();
  const [customers, setCustomers] = useState(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) return;
    api('api/xmart/dealer')
      .then((data) => setCustomers(data.customers || []))
      .catch(() => setCustomers([]));
    loadFleet().catch(() => {});
  }, [visible, loadFleet]);

  const online = (ids) =>
    ids.filter((id) => {
      const device = fleet.devices[id] || devices[id];
      const state = device ? getState(device, fleet.positions[id] || positions[id]) : 'inactive';
      return state !== 'offline' && state !== 'inactive';
    }).length;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qd = digits(q);
    const list = (customers || [])
      .filter((c) => {
        if (!q) return true;
        const text = `${c.name} ${c.email} ${c.phone || ''}`.toLowerCase();
        return text.includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd.replace(/^92/, '').replace(/^0/, '')));
      })
      .sort((a, b) => (b.deviceIds.length > 0) - (a.deviceIds.length > 0) || a.name.localeCompare(b.name));
    return list;
  }, [customers, query]);

  const ownIds = Object.keys(devices).map(Number);
  const allIds = Object.keys(fleet.devices).map(Number);
  const choose = (mode) => {
    setFleetMode(mode);
    onClose();
  };

  const Row = ({ icon, color, title, sub, ids, mode }) => (
    <Pressable style={[styles.row, fleetMode === mode && styles.rowActive]} onPress={() => choose(mode)}>
      <View style={[styles.icon, { backgroundColor: `${color}1A` }]}>
        <MaterialIcons name={icon} size={22} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title} <Text style={styles.count}>{`(${online(ids)}/${ids.length})`}</Text>
        </Text>
        {sub ? <Text style={styles.sub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {fleetMode === mode ? <MaterialIcons name="check" size={22} color={colors.teal} /> : <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />}
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.handle} />
        <Text style={styles.heading}>{isAdmin(user) ? 'Accounts' : 'My customers'}</Text>
        <View style={styles.search}>
          <MaterialIcons name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Name, username, email or phone"
            placeholderTextColor="#94A3B8"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <MaterialIcons name="close" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        {!query && (
          <>
            <Row icon="person" color={colors.teal} title="My vehicles" sub={user?.name} ids={ownIds} mode={null} />
            <Row icon="groups" color="#7C3AED" title="All, with customers' vehicles" sub="Every vehicle of you and your customers" ids={allIds} mode="all" />
            <Text style={styles.section}>Customers</Text>
          </>
        )}
        {customers == null ? (
          <ActivityIndicator style={{ marginTop: 20 }} color={colors.teal} />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(c) => String(c.id)}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.empty}>No customer found.</Text>}
            renderItem={({ item }) => (
              <Row
                icon={item.dealer ? 'storefront' : 'person-outline'}
                color={item.dealer ? '#F59E0B' : '#2563EB'}
                title={item.name}
                sub={[item.email, item.phone].filter(Boolean).join(' • ')}
                ids={item.deviceIds}
                mode={item.id}
              />
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#0006' },
  sheet: { maxHeight: '82%', backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 14, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 8 },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.subtle, borderRadius: 14, paddingHorizontal: 12, height: 46, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15, color: colors.text },
  section: { marginTop: 10, marginBottom: 4, fontSize: 12, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12 },
  rowActive: { backgroundColor: `${colors.teal}14` },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  count: { fontSize: 14, fontWeight: '600', color: colors.muted },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 1 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 20 },
});
