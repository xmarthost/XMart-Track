import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson, getBase, logout } from '../../api/server';
import { unregisterPush } from '../../state/push';
import { clearSnapshot } from '../../state/snapshot';
import { clearPreload, loaders, peek, put as keepPreloaded, refresh } from '../../state/preload';
import { useApp } from '../../state/AppState';
import { colors } from '../../state/status';
import { isAdmin, isManager, rightsOf, roleName } from '../../state/role';

export default function Me() {
  const { user, setUser, connected } = useApp();

  const manager = isManager(user);
  const rights = rightsOf(user);
  const admin = isAdmin(user);
  // administrator only: public Register in the app on / off (server setting)
  const [server, setServer] = useState(() => (admin ? peek('server') || null : null));
  const [savingServer, setSavingServer] = useState(false);
  useEffect(() => {
    if (admin) refresh('server', loaders.server).then(setServer).catch(() => {});
  }, [admin]);
  const setRegistration = async (on) => {
    setSavingServer(true);
    try {
      const saved = await apiJson('api/server', 'PUT', { ...server, registration: on });
      setServer(saved);
      keepPreloaded('server', saved);
    } catch {
      // keep the old value
    } finally {
      setSavingServer(false);
    }
  };
  // professional titles: customers use this app too
  // dealers and the administrator manage customers, vehicles, renewals and SMS from the Business tab
  const items = [
    ...(manager ? [['business-center', 'Business (customers, vehicles, renewals)', () => router.navigate('/(tabs)/business')]] : []),
    ...(!manager && rights.addTrackers ? [['add-circle-outline', 'Add a Tracker', () => router.push('/devices?add=1')]] : []),
    ...(manager ? [] : [['dashboard', 'Fleet Overview', () => router.push('/overview')]]),
    ...(!manager && rights.can('playback') ? [['assessment', 'Reports', () => router.push('/reports')]] : []),
    // notification settings: which vehicles' notifications this phone gets; on Android also battery and auto-start
    ['notifications-active', 'Notification Settings', () => router.push('/notification-setup')],
    ['record-voice-over', 'AI Voice Alerts', () => router.push('/voice-alerts')],
    ...(manager ? [] : [['devices', 'My Vehicles', () => router.push('/devices')]]),
    ['dashboard-customize', 'Map & Display', () => router.push('/appearance')],
    ['security', 'Account & Security', () => router.push('/account')],
    ['policy', 'Privacy Policy', () => Linking.openURL(`${getBase()}/privacy.html`)],
    ...(admin ? [['bug-report', 'Diagnostics & Logs', () => router.push('/diagnostics')]] : []),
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
        {admin && server ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Administrator</Text>
            <View style={styles.item}>
              <MaterialIcons name="person-add" size={22} color={colors.teal} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemText}>Public sign-up in the app</Text>
                <Text style={styles.itemHint}>{server.registration ? 'Register is shown on the login screen' : 'Off: only you and your dealers create accounts'}</Text>
              </View>
              <Switch value={Boolean(server.registration)} onValueChange={setRegistration} disabled={savingServer} trackColor={{ true: colors.teal }} />
            </View>
          </View>
        ) : null}
        <View style={styles.card}>
          <Pressable
            style={styles.item}
            onPress={async () => {
              await unregisterPush(user);
              await logout();
              await clearSnapshot();
              clearPreload();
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
  itemHint: { fontSize: 12, color: colors.muted, marginTop: 2 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: colors.muted, paddingHorizontal: 16, paddingTop: 12 },
});
