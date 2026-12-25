import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../state/AppState';
import { colors, getState } from '../state/status';
import { isAdmin } from '../state/role';

const digits = (s) => String(s || '').replace(/\D/g, '');
const plain = (s) => String(s || '').toLowerCase().replace(/[\s-]/g, '');

// Account switching like WanWay: "Search My Customers" lists the dealer's customers as Name (online/total);
// tapping one enters that customer's account (the header then shows their name and everything is done as
// them). The dealer's own name at the top goes back. Search by name, username / email, phone or car number.
export default function CustomerPicker({ visible, onClose }) {
  const insets = useSafeAreaInsets();
  const { user, homeUser, switchAccount, accounts, setAccounts, loadAccounts, devices, fleet, fleetMode, setFleetMode } = useApp();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(null);
  const home = homeUser || user;

  // the list belongs to the account that signed in and is loaded in the background after the app starts
  // (and kept on the phone), so it shows at once; opening it refreshes it quietly
  useEffect(() => {
    if (!visible || homeUser) return;
    loadAccounts().catch(() => setAccounts((previous) => previous || { customers: [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, homeUser]);
  // own vehicles: kept from the own account (while inside a customer's, devices are the customer's)
  const ownIdsRef = useRef([]);
  if (!homeUser) ownIdsRef.current = Object.keys(devices).map(Number);

  const online = (ids) =>
    ids.filter((id) => {
      const device = fleet.devices[id];
      const state = device ? getState(device, fleet.positions[id]) : 'inactive';
      return state !== 'offline' && state !== 'inactive';
    }).length;

  // tree like WanWay: an account with accounts under it (sub-dealers, sub-customers) has a + / − button;
  // every level comes in the one list loaded in the background, so opening a branch never waits
  const [open, setOpen] = useState(() => new Set());
  const tree = useMemo(() => {
    const list = accounts?.customers || [];
    const ids = new Set(list.map((c) => c.id));
    const children = {};
    list.forEach((c) => {
      const parent = c.parentId != null && ids.has(c.parentId) ? c.parentId : 0;
      (children[parent] = children[parent] || []).push(c);
    });
    const order = (a, b) => (b.deviceIds.length > 0) - (a.deviceIds.length > 0) || a.name.localeCompare(b.name);
    Object.values(children).forEach((items) => items.sort(order));
    return children;
  }, [accounts]);
  const toggle = (id) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const treeRows = useMemo(() => {
    const out = [];
    const walk = (parent, depth, seen) => {
      (tree[parent] || []).forEach((c) => {
        if (seen.has(c.id)) return;
        const kids = (tree[c.id] || []).length;
        out.push({ ...c, depth, kids });
        if (kids && open.has(c.id)) walk(c.id, depth + 1, new Set([...seen, c.id]));
      });
    };
    walk(0, 0, new Set());
    return out;
  }, [tree, open]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return treeRows;
    const qd = digits(q).replace(/^92/, '').replace(/^0/, '');
    const qp = plain(q);
    return (accounts?.customers || [])
      .filter((c) => {
        if (!q) return true;
        const text = `${c.name} ${c.email} ${c.phone || ''}`.toLowerCase();
        if (text.includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd))) return true;
        // car number / vehicle name / IMEI of any of the customer's vehicles
        return c.deviceIds.some((id) => {
          const d = fleet.devices[id];
          return d && (plain(d.name).includes(qp) || String(d.uniqueId || '').includes(q));
        });
      })
      .sort((a, b) => (b.deviceIds.length > 0) - (a.deviceIds.length > 0) || a.name.localeCompare(b.name));
  }, [accounts, query, fleet, treeRows]);

  const enter = async (account) => {
    if (account.id === user.id && fleetMode == null) {
      onClose();
      return;
    }
    setBusy(account.id);
    try {
      if (account.id !== user.id) await switchAccount(account);
      setFleetMode(null);
      setQuery('');
      onClose();
    } catch (error) {
      Alert.alert('Could not open this account', String(error?.message || error).slice(0, 200));
    } finally {
      setBusy(null);
    }
  };

  const Row = ({ icon, color, title, sub, ids, active, onPress, id, depth = 0, kids = 0, expanded, onToggle }) => (
    <Pressable style={[styles.row, active && styles.rowActive, { paddingLeft: 6 + depth * 18 }]} onPress={onPress} disabled={busy != null}>
      {onToggle !== undefined && (
        kids ? (
          <Pressable onPress={onToggle} hitSlop={10} style={styles.toggle}>
            <MaterialIcons name={expanded ? 'indeterminate-check-box' : 'add-box'} size={24} color="#2563EB" />
          </Pressable>
        ) : (
          <View style={styles.toggle} />
        )
      )}
      <View style={[styles.icon, { backgroundColor: `${color}1A` }]}>
        <MaterialIcons name={icon} size={22} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>
          {title} {ids ? <Text style={styles.count}>{`(${online(ids)}/${ids.length})`}</Text> : null}
        </Text>
        {sub ? <Text style={styles.sub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {busy === id ? (
        <ActivityIndicator color={colors.teal} />
      ) : active ? (
        <MaterialIcons name="check" size={22} color={colors.teal} />
      ) : (
        <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />
      )}
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.handle} />
        <Text style={styles.heading}>{isAdmin(home) ? 'Search Accounts' : 'Search My Customers'}</Text>
        <View style={styles.search}>
          <MaterialIcons name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Name, username, phone or car number"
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
            <Row
              id={home.id}
              icon="person"
              color={colors.teal}
              title={home.name}
              sub={homeUser ? 'Back to my account' : 'My account'}
              ids={ownIdsRef.current}
              active={!homeUser && fleetMode == null}
              onPress={() => enter(home)}
            />
            {!homeUser && (
              <Row
                id="all"
                icon="groups"
                color="#7C3AED"
                title="All vehicles"
                sub="Mine and every customer's on one map"
                ids={Object.keys(fleet.devices).map(Number)}
                active={fleetMode === 'all'}
                onPress={() => {
                  setFleetMode('all');
                  onClose();
                }}
              />
            )}
            <Text style={styles.section}>Customers</Text>
          </>
        )}
        {accounts == null && homeUser ? (
          <Text style={styles.empty}>{`Tap ${home.name} above to go back; your customers are listed there.`}</Text>
        ) : accounts == null ? (
          <ActivityIndicator style={{ marginTop: 20 }} color={colors.teal} />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(c) => String(c.id)}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.empty}>No customer found.</Text>}
            renderItem={({ item }) => (
              <Row
                id={item.id}
                icon={item.dealer ? 'storefront' : 'person-outline'}
                color={item.dealer ? '#F59E0B' : '#2563EB'}
                title={item.name}
                sub={[item.email, item.phone].filter(Boolean).join(' • ')}
                ids={item.deviceIds}
                active={item.id === user.id}
                onPress={() => enter(item)}
                depth={query ? 0 : item.depth}
                kids={query ? 0 : item.kids}
                expanded={open.has(item.id)}
                onToggle={query ? undefined : () => toggle(item.id)}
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
  toggle: { width: 26, alignItems: 'center', marginRight: -4 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  count: { fontSize: 14, fontWeight: '600', color: colors.muted },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 1 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 20 },
});
