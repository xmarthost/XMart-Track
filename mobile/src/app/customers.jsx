import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors, formatDateTime } from '../state/status';
import { isAdmin, isDealer } from '../state/role';
import { Button, Card, SwitchRow, ui, useContentStyle } from '../components/ui';
import IconBadge from '../components/IconBadge';

// Dealer portal / admin: customer accounts (and, for the administrator, dealer accounts).
// A dealer sees and manages only the customers they created or who linked one of their trackers.
export default function Customers() {
  const contentStyle = useContentStyle();
  const { user, devices } = useApp();
  const admin = isAdmin(user);
  const [users, setUsers] = useState(null);
  const [tab, setTab] = useState('customers');
  const [query, setQuery] = useState('');
  const [server, setServer] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [vehicleCount, setVehicleCount] = useState(null);

  const load = useCallback(async () => {
    try {
      const list = await api('api/users');
      setUsers(list.filter((u) => u.id !== user?.id));
    } catch (e) {
      setUsers([]);
      Alert.alert('Customers', String(e.message || e));
    }
    if (admin) api('api/server').then(setServer).catch(() => {});
    // the administrator counts every vehicle on the server, a dealer their own
    api(admin ? 'api/devices?all=true&excludeAttributes=true' : 'api/devices?excludeAttributes=true')
      .then((list) => setVehicleCount(list.length))
      .catch(() => {});
  }, [admin, user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const saveServer = async (changes) => {
    const next = { ...server, ...changes, attributes: { ...server.attributes, ...(changes.attributes || {}) } };
    setServer(next);
    try {
      setServer(await apiJson('api/server', 'PUT', next));
    } catch (e) {
      Alert.alert('Settings', String(e.message || e));
      load();
    }
  };

  const list = (users || [])
    .filter((u) => (tab === 'dealers' ? isDealer(u) : !isDealer(u) && !u.administrator))
    .filter((u) => !query || `${u.name} ${u.email} ${u.phone || ''}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const dealers = (users || []).filter(isDealer).length;
  const customers = (users || []).filter((u) => !isDealer(u) && !u.administrator).length;
  const expired = (u) => u.expirationTime && new Date(u.expirationTime) < new Date();

  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={contentStyle}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{admin ? 'Admin portal' : 'Dealer portal'}</Text>
        <View style={styles.heroStats}>
          {[
            ['Customers', customers],
            ...(admin ? [['Dealers', dealers]] : []),
            ['Vehicles', vehicleCount ?? Object.keys(devices).length],
          ].map(([label, n]) => (
            <View key={label} style={styles.heroStat}>
              <Text style={styles.heroNumber}>{n}</Text>
              <Text style={styles.heroLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      {admin && (
        <View style={styles.tabs}>
          {[
            ['customers', `Customers (${customers})`],
            ['dealers', `Dealers (${dealers})`],
          ].map(([key, label]) => (
            <Pressable key={key} style={[styles.tab, tab === key && styles.tabActive]} onPress={() => setTab(key)}>
              <Text style={[styles.tabText, tab === key && { color: '#FFF' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Button
        title={tab === 'dealers' ? 'New dealer' : 'New customer'}
        icon="person-add"
        onPress={() => router.push(`/customer?new=1${tab === 'dealers' ? '&dealer=1' : ''}`)}
      />

      <View style={styles.search}>
        <MaterialIcons name="search" size={20} color={colors.muted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Name, email or phone"
          placeholderTextColor="#94A3B8"
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <Card>
        {users === null && <Text style={ui.help}>Loading…</Text>}
        {users !== null && list.length === 0 && (
          <Text style={ui.help}>{tab === 'dealers' ? 'No dealers yet.' : 'No customers yet. Create one, or give a customer a vehicle link code.'}</Text>
        )}
        {list.map((u) => (
          <Pressable key={u.id} style={ui.row} onPress={() => router.push(`/customer?id=${u.id}`)}>
            <IconBadge icon={isDealer(u) ? 'storefront' : 'person'} color={u.disabled || expired(u) ? 'slate' : isDealer(u) ? 'purple' : 'teal'} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={ui.rowTitle} numberOfLines={1}>{u.name}</Text>
              <Text style={ui.rowSub} numberOfLines={1}>{`${u.email}${u.phone ? ` • ${u.phone}` : ''}`}</Text>
              <Text style={[ui.rowSub, (u.disabled || expired(u)) && { color: colors.offline }]}>
                {u.disabled
                  ? 'Disabled'
                  : expired(u)
                    ? `Expired ${formatDateTime(u.expirationTime, false)}`
                    : u.expirationTime
                      ? `Valid until ${formatDateTime(u.expirationTime, false)}`
                      : 'No expiry'}
              </Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />
          </Pressable>
        ))}
      </Card>

      {admin && server && (
        <Card title="Customer sign-up" subtitle="How new customers get an account.">
          <SwitchRow
            label="Customers can create an account in the app"
            value={Boolean(server.registration)}
            onValueChange={(on) => saveServer({ registration: on })}
          />
          <SwitchRow
            label="Customers can add a new tracker with its IMEI only (no link code)"
            value={Boolean(server.attributes?.['xm.selfLink'])}
            onValueChange={(on) => saveServer({ attributes: { 'xm.selfLink': on } })}
          />
          <Text style={[ui.help, { marginTop: 8 }]}>
            Trackers already on the server always need their link code (Devices → vehicle → Customer link code), so nobody can take a vehicle that is not theirs.
          </Text>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.tealDark, borderRadius: 20, padding: 18 },
  heroTitle: { color: '#FFF', fontSize: 20, fontWeight: '800' },
  heroStats: { flexDirection: 'row', marginTop: 12, gap: 10 },
  heroStat: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  heroNumber: { color: '#FFF', fontSize: 22, fontWeight: '800' },
  heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.teal, alignItems: 'center', backgroundColor: colors.card },
  tabActive: { backgroundColor: colors.teal },
  tabText: { color: colors.teal, fontWeight: '700' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
});
