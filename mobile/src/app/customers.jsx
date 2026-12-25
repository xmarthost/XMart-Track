import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { canCreateDealers, isAdmin } from '../state/role';
import { Button, Card, SwitchRow, ui, useContentStyle } from '../components/ui';
import IconBadge from '../components/IconBadge';
import { expiryColor, expiryText } from '../components/ExpiryPicker';

// Dealer portal (admin portal for the administrator): customers, vehicles, expiries and quick
// access to every vehicle. Expiry belongs to each vehicle; accounts never expire.
const SOON_DAYS = 30;
const daysLeft = (time) => (time ? (new Date(time).getTime() - Date.now()) / 864e5 : null);
const expiryState = (time) => {
  const days = daysLeft(time);
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  return days <= SOON_DAYS ? 'soon' : 'ok';
};

export default function Customers() {
  const contentStyle = useContentStyle();
  const { user, devices, setSelectedId } = useApp();
  const admin = isAdmin(user);
  const makesDealers = canCreateDealers(user);
  const [data, setData] = useState(null);
  const params = useLocalSearchParams();
  // the Business tab opens this screen on a given list (tab=customers|dealers|vehicles, filter=soon|expired|…)
  const [tab, setTab] = useState(['customers', 'dealers', 'vehicles'].includes(params.tab) ? params.tab : 'vehicles');
  const [filter, setFilter] = useState(['online', 'soon', 'expired', 'unassigned'].includes(params.filter) ? params.filter : 'all');
  const [query, setQuery] = useState('');
  const [server, setServer] = useState(null);
  const [smsStatus, setSmsStatus] = useState(null);
  const smsFirst = Boolean(params.sms); // opened from Me → SMS gateway
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api('api/xmart/dealer'));
    } catch (e) {
      setData({ customers: [], vehicles: [] });
      Alert.alert('Dealer portal', String(e.message || e));
    }
    if (admin) {
      api('api/server').then(setServer).catch(() => {});
      api('api/xmart/sms-gateway/history?limit=1').then(setSmsStatus).catch(() => setSmsStatus(null));
    }
  }, [admin]);

  const setDealerSms = async (enabled) => {
    setData((d) => ({ ...d, smsOff: !enabled }));
    try {
      await apiJson('api/xmart/dealer/sms', 'PUT', { enabled });
    } catch (e) {
      Alert.alert('SMS', String(e.message || e));
      load();
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const saveServer = async (changes) => {
    const next = { ...server, ...changes };
    setServer(next);
    try {
      setServer(await apiJson('api/server', 'PUT', next));
    } catch (e) {
      Alert.alert('Settings', String(e.message || e));
      load();
    }
  };

  const all = data?.customers || [];
  const customers = all.filter((c) => !c.dealer);
  const dealers = all.filter((c) => c.dealer);
  const vehicles = (data?.vehicles || []).map((v) => ({ ...v, status: devices[v.id]?.status || v.status }));
  const nameOf = (id) => all.find((c) => c.id === id)?.name;

  const stats = {
    customers: customers.length,
    vehicles: vehicles.length,
    online: vehicles.filter((v) => v.status === 'online' && expiryState(v.expirationTime) !== 'expired').length,
    soon: vehicles.filter((v) => expiryState(v.expirationTime) === 'soon').length,
    expired: vehicles.filter((v) => expiryState(v.expirationTime) === 'expired').length,
    unassigned: vehicles.filter((v) => v.customerIds.length === 0).length,
  };
  const tiles = [
    ['people', 'Customers', stats.customers, 'teal', () => setTab('customers')],
    ['directions-car', 'Vehicles', stats.vehicles, 'blue', () => { setTab('vehicles'); setFilter('all'); }],
    ['wifi', 'Online now', stats.online, 'green', () => { setTab('vehicles'); setFilter('online'); }],
    ['hourglass-bottom', `Expiring ${SOON_DAYS} days`, stats.soon, 'amber', () => { setTab('vehicles'); setFilter('soon'); }],
    ['event-busy', 'Expired', stats.expired, 'red', () => { setTab('vehicles'); setFilter('expired'); }],
    ['link-off', 'Not given', stats.unassigned, 'slate', () => { setTab('vehicles'); setFilter('unassigned'); }],
  ];

  const q = query.trim().toLowerCase();
  const shownVehicles = vehicles
    .filter((v) => {
      if (filter === 'online') return v.status === 'online';
      if (filter === 'soon') return expiryState(v.expirationTime) === 'soon';
      if (filter === 'expired') return expiryState(v.expirationTime) === 'expired';
      if (filter === 'unassigned') return v.customerIds.length === 0;
      return true;
    })
    .filter((v) => !q || `${v.name} ${v.uniqueId} ${v.phone || ''} ${v.customerIds.map(nameOf).join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) => (daysLeft(a.expirationTime) ?? 1e9) - (daysLeft(b.expirationTime) ?? 1e9));
  const shownCustomers = (tab === 'dealers' ? dealers : customers)
    .filter((c) => !q || `${c.name} ${c.email} ${c.phone || ''}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  // own vehicles open in Monitor; a dealer's / customer's vehicle opens on its own screen
  // (it is not added to this account's Monitor list)
  const showOnMap = (id) => {
    if (devices[id]) {
      setSelectedId(id);
      router.navigate('/(tabs)');
    } else {
      router.push(`/portal-vehicle?id=${id}`);
    }
  };
  const filterLabel = { all: 'All vehicles', online: 'Online now', soon: `Expiring in ${SOON_DAYS} days`, expired: 'Expired', unassigned: 'Not given to a customer' };

  const smsCard = data && (admin ? server : true) && (
        <Card
          title="SMS Gateway"
          subtitle={admin
            ? 'Alert SMS to customers go out from the phone with the XMart SMS app. Switch off to stop all alert SMS.'
            : 'Alert SMS to your customers (ACC, alarms, geofence …) go to their WhatsApp & SMS numbers.'}
        >
          {admin ? (
            <>
              <SwitchRow
                label="Alert SMS for everyone"
                value={server.attributes?.['xm.sms.enabled'] !== false}
                onValueChange={(on) => saveServer({ attributes: { ...server.attributes, 'xm.sms.enabled': on } })}
              />
              {server.attributes?.['xm.sms.provider'] === 'xmartApp' && (
                <Text style={[ui.help, { color: smsStatus && Date.now() - smsStatus.lastContact < 90000 ? colors.moving : colors.offline }]}>
                  {smsStatus && Date.now() - smsStatus.lastContact < 90000
                    ? 'XMart SMS phone connected'
                    : 'XMart SMS phone not connected: open the app on the phone and press Start'}
                </Text>
              )}
              <Button title="Message Templates (SMS & WhatsApp)" icon="edit-note" outline style={{ marginTop: 10 }} onPress={() => router.push('/sms-messages')} />
            </>
          ) : (
            <>
              <SwitchRow
                label="Alert SMS for my customers"
                value={!data.smsOff && !data.smsBlocked && data.smsEnabled}
                disabled={data.smsBlocked || !data.smsEnabled}
                onValueChange={setDealerSms}
              />
              {(data.smsBlocked || !data.smsEnabled) && (
                <Text style={[ui.help, { color: colors.offline }]}>Alert SMS are switched off by the admin.</Text>
              )}
              <Text style={ui.help}>One customer only: open the customer → Rights → Alert SMS.</Text>
            </>
          )}
        </Card>
      );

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
      <Stack.Screen options={{ title: admin ? 'Admin Portal' : 'My Dealer Portal' }} />
      {smsFirst && smsCard}
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{admin ? 'Admin portal' : 'Dealer portal'}</Text>
        <Text style={styles.heroSub}>Customers, vehicles and expiries</Text>
        <View style={styles.actions}>
          <Pressable style={styles.action} onPress={() => router.push('/customer?new=1')}>
            <IconBadge icon="person-add" color="teal" size={42} />
            <Text style={styles.actionText}>New customer</Text>
          </Pressable>
          <Pressable style={styles.action} onPress={() => router.push('/devices?add=1')}>
            <IconBadge icon="add-circle-outline" color="blue" size={42} />
            <Text style={styles.actionText}>Add a tracker</Text>
          </Pressable>
          {makesDealers && (
            <Pressable style={styles.action} onPress={() => router.push('/customer?new=1&dealer=1')}>
              <IconBadge icon="storefront" color="purple" size={42} />
              <Text style={styles.actionText}>New dealer</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.tiles}>
        {tiles.map(([icon, label, value, color, onPress]) => (
          <Pressable key={label} style={styles.tile} onPress={onPress}>
            <IconBadge icon={icon} color={color} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={styles.tileValue}>{data ? value : '…'}</Text>
              <Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
            </View>
          </Pressable>
        ))}
      </View>

      <View style={styles.tabs}>
        {[
          ['vehicles', `Vehicles (${vehicles.length})`],
          ['customers', `Customers (${customers.length})`],
          ...(makesDealers ? [['dealers', `Dealers (${dealers.length})`]] : []),
        ].map(([key, label]) => (
          <Pressable key={key} style={[styles.tab, tab === key && styles.tabActive]} onPress={() => setTab(key)}>
            <Text style={[styles.tabText, tab === key && { color: '#FFF' }]} numberOfLines={1}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.search}>
        <MaterialIcons name="search" size={20} color={colors.muted} />
        <TextInput style={styles.searchInput} placeholder="Name, IMEI, phone or customer" placeholderTextColor="#94A3B8" value={query} onChangeText={setQuery} />
      </View>

      {tab === 'vehicles' ? (
        <Card>
          <View style={styles.filterRow}>
            <Text style={styles.filterText}>{filterLabel[filter]}</Text>
            {filter !== 'all' && (
              <Pressable onPress={() => setFilter('all')} hitSlop={8}>
                <Text style={styles.clear}>Show all</Text>
              </Pressable>
            )}
          </View>
          {data && shownVehicles.length === 0 && <Text style={ui.help}>No vehicles here.</Text>}
          {shownVehicles.map((v) => (
            <Pressable key={v.id} style={ui.row} onPress={() => router.push(`/devices?id=${v.id}`)}>
              <IconBadge
                icon="directions-car"
                color={expiryState(v.expirationTime) === 'expired' ? 'red' : v.status === 'online' ? 'green' : 'slate'}
                size={40}
              />
              <View style={{ flex: 1 }}>
                <Text style={ui.rowTitle} numberOfLines={1}>{v.name}</Text>
                <Text style={ui.rowSub} numberOfLines={1}>
                  {`${v.uniqueId} • ${v.customerIds.length ? v.customerIds.map(nameOf).filter(Boolean).join(', ') : 'On my account'}`}
                </Text>
                <Text style={[ui.rowSub, { color: expiryColor(v.expirationTime), fontWeight: '700' }]}>{expiryText(v.expirationTime)}</Text>
              </View>
              <Pressable hitSlop={10} onPress={() => showOnMap(v.id)}>
                <MaterialIcons name="my-location" size={24} color={colors.teal} />
              </Pressable>
            </Pressable>
          ))}
        </Card>
      ) : (
        <Card>
          {data && shownCustomers.length === 0 && (
            <Text style={ui.help}>{tab === 'dealers' ? 'No dealers yet.' : 'No customers yet. Tap "New customer".'}</Text>
          )}
          {shownCustomers.map((c) => {
            const next = c.deviceIds.map((id) => vehicles.find((v) => v.id === id)?.expirationTime).filter(Boolean).sort()[0];
            return (
              <Pressable key={c.id} style={ui.row} onPress={() => router.push(`/customer?id=${c.id}`)}>
                <IconBadge icon={c.dealer ? 'storefront' : 'person'} color={c.disabled ? 'slate' : c.dealer ? 'purple' : 'teal'} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.rowTitle} numberOfLines={1}>{c.name}</Text>
                  <Text style={ui.rowSub} numberOfLines={1}>{`${c.email}${c.phone ? ` • ${c.phone}` : ''}`}</Text>
                  <Text style={[ui.rowSub, next && { color: expiryColor(next), fontWeight: '700' }]}>
                    {`${c.deviceIds.length} vehicle${c.deviceIds.length === 1 ? '' : 's'}${next ? ` • next expiry ${expiryText(next)}` : ''}${c.disabled ? ' • disabled' : ''}`}
                  </Text>
                </View>
                <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />
              </Pressable>
            );
          })}
        </Card>
      )}

      {!smsFirst && smsCard}

      {admin && server && (
        <Card title="Customer sign-up" subtitle="Customers can also create their own account in the app; you then give them their vehicles.">
          <SwitchRow label="Customers can create an account in the app" value={Boolean(server.registration)} onValueChange={(on) => saveServer({ registration: on })} />
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.tealDark, borderRadius: 20, padding: 18 },
  heroTitle: { color: '#FFF', fontSize: 21, fontWeight: '800' },
  heroSub: { color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  action: { flex: 1, alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 14, paddingVertical: 10 },
  actionText: { color: '#FFF', fontWeight: '700', fontSize: 12.5 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48.8%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, padding: 10, elevation: 1 },
  tileValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  tileLabel: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.teal, alignItems: 'center', backgroundColor: colors.card },
  tabActive: { backgroundColor: colors.teal },
  tabText: { color: colors.teal, fontWeight: '700', fontSize: 13 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
  filterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  filterText: { fontSize: 15, fontWeight: '800', color: colors.text },
  clear: { color: colors.teal, fontWeight: '700' },
});
