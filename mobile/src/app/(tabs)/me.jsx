import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { MaterialIcons } from '@expo/vector-icons';
import { getBase, logout } from '../../api/server';
import { unregisterPush } from '../../state/push';
import { clearSnapshot } from '../../state/snapshot';
import { useApp } from '../../state/AppState';
import { colors } from '../../state/status';
import { isAdmin, isManager, rightsOf, roleName } from '../../state/role';

export default function Me() {
  const { user, setUser, connected } = useApp();
  const web = (path) => Linking.openURL(`${getBase()}/${path}`);

  const manager = isManager(user);
  const rights = rightsOf(user);
  const admin = isAdmin(user);
  // professional titles: customers use this app too
  const items = [
    ...(manager
      ? [
          ['storefront', admin ? 'Admin Portal' : 'My Dealer Portal', () => router.push('/customers')],
          ['add-circle-outline', 'Add a Tracker', () => router.push('/devices?add=1')],
          ['toggle-on', 'SMS Gateway', () => router.push('/customers?sms=1')],
          ...(admin ? [['edit-note', 'Message Templates (SMS & WhatsApp)', () => router.push('/sms-messages')]] : []),
        ]
      : rights.addTrackers
        ? [['add-circle-outline', 'Add a Tracker', () => router.push('/devices?add=1')]]
        : []),
    ['dashboard', 'Fleet Overview', () => router.push('/overview')],
    ...(rights.can('playback') ? [['assessment', 'Reports', () => router.push('/reports')]] : []),
    // which alerts are sent is set by the administrator; alerts go to the numbers saved on each vehicle
    ...(admin ? [['sms', 'WhatsApp & SMS Alerts', () => router.push('/alert-settings')]] : []),
    ['notifications-active', 'Notification Settings', () => router.push('/notification-setup')],
    ...(manager ? [] : [['devices', 'My Vehicles', () => router.push('/devices')]]),
    ['dashboard-customize', 'Map & Display', () => router.push('/appearance')],
    ['security', 'Account & Security', () => router.push('/account')],
    ['policy', 'Privacy Policy', () => Linking.openURL(`${getBase()}/privacy.html`)],
    ...(admin ? [['bug-report', 'Diagnostics & Logs', () => router.push('/diagnostics')]] : []),
    ...(manager ? [['admin-panel-settings', admin ? 'Server Administration (Web)' : 'Dealer Portal (Web)', () => web(admin ? 'settings/integrations' : 'settings/users')]] : []),
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView>
        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.name || '?').charAt(0).toUpperCase()}</Text>
          </View>
          <View>
            <Text style={styles.name}>{user?.name}</Text>
            <Text style={styles.email}>{`${user?.email} • ${roleName(user)}`}</Text>
            <Text style={styles.email}>{connected ? '● Live connected' : '○ Reconnecting…'}</Text>
          </View>
        </View>
        <View style={styles.card}>
          {items.map(([icon, label, onPress]) => (
            <Pressable key={label} style={styles.item} onPress={onPress} android_ripple={{ color: colors.border }}>
              <MaterialIcons name={icon} size={22} color={colors.teal} />
              <Text style={styles.itemText}>{label}</Text>
              <MaterialIcons name="chevron-right" size={22} color="#94A3B8" />
            </Pressable>
          ))}
        </View>
        <View style={styles.card}>
          <Pressable
            style={styles.item}
            onPress={async () => {
              await unregisterPush(user);
              await logout();
              await clearSnapshot();
              setUser(null);
              router.replace('/login');
            }}
          >
            <MaterialIcons name="logout" size={22} color={colors.offline} />
            <Text style={[styles.itemText, { color: colors.offline }]}>Log out</Text>
          </Pressable>
        </View>
        <Text style={{ textAlign: 'center', color: colors.muted, marginTop: 16, marginBottom: 8 }}>
          XMart Track · Version {Constants.expoConfig?.version} (build {Constants.expoConfig?.android?.versionCode || Constants.expoConfig?.ios?.buildNumber || '-'})
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 24, paddingTop: 36, backgroundColor: colors.tealDark },
  avatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 30, color: '#FFF', fontWeight: '700' },
  name: { fontSize: 22, fontWeight: '800', color: '#FFF' },
  email: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  card: { margin: 12, marginBottom: 0, borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.background },
  itemText: { flex: 1, fontSize: 16, fontWeight: '500', color: colors.text },
});
