import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { api, getBase } from '../../api/server';
import { useApp } from '../../state/AppState';
import { colors } from '../../state/status';
import { canCreateDealers, isAdmin } from '../../state/role';
import { loadPrefs, savePrefs, loadBusinessCache, saveBusinessCache } from '../../state/snapshot';
import { useContentStyle } from '../../components/ui';
import IconBadge from '../../components/IconBadge';

const SOON_DAYS = 30;
const daysLeft = (time) => (time ? (new Date(time).getTime() - Date.now()) / 864e5 : null);

// Business: everything a dealer (or the administrator) manages, in one place. Shown only to accounts
// that have customers; plain customers do not see this tab.
export default function Business() {
  const contentStyle = useContentStyle();
  const { user, devices } = useApp();
  const admin = isAdmin(user);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [withSub, setWithSub] = useState(true);
  const [homepage, setHomepage] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const summary = await api('api/xmart/dealer', { timeout: 30000 });
      setData(summary);
      saveBusinessCache(user?.id, summary);
      setError(null);
    } catch (e) {
      setError(String(e.message || e));
    }
  }, [user?.id]);
  // the last counters at once (saved last time, or loaded when the app opened), then fresh ones
  useEffect(() => {
    loadBusinessCache(user?.id).then((cached) => {
      if (cached) setData((current) => current || cached);
    });
  }, [user?.id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    loadPrefs().then((p) => {
      setHomepage(p.homeTab === 'business');
      if (p.includeSub === false) setWithSub(false);
    });
  }, []);

  // sub-customers: accounts that sit under one of my customers (not directly under me)
  const all = data?.customers || [];
  const isSub = (c) => (c.parentIds || []).length > 0;
  const listed = withSub ? all : all.filter((c) => !isSub(c));
  const listedIds = new Set(listed.map((c) => c.id));
  const subIds = new Set(all.filter(isSub).map((c) => c.id));
  const vehicles = (data?.vehicles || [])
    .filter((v) => withSub || v.customerIds.length === 0 || v.customerIds.some((id) => listedIds.has(id) || !subIds.has(id)))
    .map((v) => ({ ...v, status: devices[v.id]?.status || v.status }));
  const expired = vehicles.filter((v) => (daysLeft(v.expirationTime) ?? 1) < 0).length;
  const soon = vehicles.filter((v) => {
    const d = daysLeft(v.expirationTime);
    return d != null && d >= 0 && d <= SOON_DAYS;
  }).length;
  const stats = [
    ['Total', vehicles.length, '/customers?tab=vehicles', 'directions-car', '#2563EB'],
    ['Stock', vehicles.filter((v) => v.customerIds.length === 0).length, '/customers?tab=vehicles&filter=unassigned', 'inventory-2', '#7C3AED'],
    ['Online', vehicles.filter((v) => v.status === 'online').length, '/customers?tab=vehicles&filter=online', 'wifi-tethering', '#16A34A'],
    ['Expiring', soon, '/customers?tab=vehicles&filter=soon', 'schedule', '#D97706'],
    ['Expired', expired, '/customers?tab=vehicles&filter=expired', 'event-busy', '#DC2626'],
    ['Customers', listed.filter((c) => !c.dealer).length, '/customers?tab=customers', 'groups', '#0D9488'],
  ];

  const quick = [
    ['person-add', 'Add Customer', 'teal', () => router.push('/customer?new=1')],
    ['add-circle', 'Add Device', 'blue', () => router.push('/devices?add=1')],
    ['autorenew', 'Renew', 'amber', () => router.push('/customers?tab=vehicles&filter=soon')],
    ['swap-horiz', 'Transfer Device', 'purple', () => router.push('/transfer')],
  ];

  const web = (path) => Linking.openURL(`${getBase()}/${path}`);
  const list = [
    ['people', 'Customers', 'All customer accounts, enter any account', () => router.push('/customers?tab=customers')],
    ...(canCreateDealers(user) ? [['storefront', 'Dealers', 'Dealer accounts and their customers', () => router.push('/customers?tab=dealers')]] : []),
    ['directions-car', 'All Vehicles', 'Every tracker, its customer and expiry', () => router.push('/customers?tab=vehicles')],
    ['event-busy', 'Expired & Renewals', 'Vehicles to renew', () => router.push('/customers?tab=vehicles&filter=expired')],
    ['dashboard', 'Fleet Overview', 'Moving, stopped and offline at a glance', () => router.push('/overview')],
    ['assessment', 'Reports', 'Trips, stops, distance and more', () => router.push('/reports')],
    ['toggle-on', 'SMS Gateway', 'Tracker commands by SMS', () => router.push('/customers?sms=1')],
    ...(admin
      ? [
          ['sms', 'WhatsApp & SMS Alerts', 'Which alerts customers receive', () => router.push('/alert-settings')],
          ['edit-note', 'Message Templates', 'SMS & WhatsApp texts', () => router.push('/sms-messages')],
        ]
      : []),
    ...(canCreateDealers(user)
      ? [['add-business', 'New Dealer', 'Create a dealer account', () => router.push('/customer?new=1&dealer=1')]]
      : []),
    ['lock-reset', 'Reset a Customer Password', 'Open the customer, then change the password', () => router.push('/customers?tab=customers')],
    ['security', 'Change My Password', 'Account & Security', () => router.push('/account')],
    ['admin-panel-settings', admin ? 'Server Administration (Web)' : 'Dealer Portal (Web)', 'Opens in the browser', () => web(admin ? 'settings/integrations' : 'settings/users')],
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Business</Text>
        <Text style={styles.subtitle} numberOfLines={1}>{user?.name}</Text>
      </View>
      <ScrollView
        contentContainerStyle={contentStyle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        <View style={styles.card}>
          <View style={styles.statsGrid}>
            {stats.map(([label, value, path, icon, tint]) => (
              <Pressable key={label} style={styles.stat} onPress={() => router.push(path)}>
                <View style={[styles.statIcon, { backgroundColor: `${tint}1A` }]}>
                  <MaterialIcons name={icon} size={20} color={tint} />
                </View>
                <Text style={[styles.statValue, label === 'Expired' && value > 0 && { color: '#DC2626' }, label === 'Expiring' && value > 0 && { color: '#D97706' }]}>
                  {data ? value : '–'}
                </Text>
                <Text style={styles.statLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.subRow}>
            <Text style={styles.subText}>Include sub-customers</Text>
            <Switch
              value={withSub}
              onValueChange={(v) => {
                setWithSub(v);
                savePrefs({ includeSub: v });
              }}
              trackColor={{ true: colors.teal }}
            />
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>

        <View style={[styles.card, styles.quick]}>
          {quick.map(([icon, label, color, onPress]) => (
            <Pressable key={label} style={styles.quickItem} onPress={onPress}>
              <IconBadge icon={icon} color={color} size={48} />
              <Text style={styles.quickText} numberOfLines={2}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.card}>
          {list.map(([icon, label, hint, onPress]) => (
            <Pressable key={label} style={styles.item} onPress={onPress} android_ripple={{ color: colors.border }}>
              <MaterialIcons name={icon} size={22} color={colors.teal} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemText}>{label}</Text>
                <Text style={styles.itemHint} numberOfLines={1}>{hint}</Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />
            </Pressable>
          ))}
          <View style={[styles.item, { borderBottomWidth: 0 }]}>
            <MaterialIcons name="home" size={22} color={colors.teal} />
            <View style={{ flex: 1 }}>
              <Text style={styles.itemText}>Set as homepage</Text>
              <Text style={styles.itemHint}>Open the app on Business</Text>
            </View>
            <Switch
              value={homepage}
              onValueChange={(v) => {
                setHomepage(v);
                savePrefs({ homeTab: v ? 'business' : null });
              }}
              trackColor={{ true: colors.teal }}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, backgroundColor: colors.tealDark },
  title: { fontSize: 24, fontWeight: '800', color: '#FFF' },
  subtitle: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  card: { borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden', marginBottom: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 6 },
  stat: { width: '33.33%', alignItems: 'center', paddingVertical: 12 },
  statIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 2, fontWeight: '600' },
  subRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.background },
  subText: { fontSize: 14, color: colors.text, fontWeight: '600' },
  error: { color: '#DC2626', paddingHorizontal: 16, paddingBottom: 10 },
  quick: { flexDirection: 'row', paddingVertical: 14 },
  quickItem: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  quickText: { fontSize: 12, fontWeight: '600', color: colors.text, textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.background },
  itemText: { fontSize: 15, fontWeight: '600', color: colors.text },
  itemHint: { fontSize: 12, color: colors.muted, marginTop: 1 },
});
