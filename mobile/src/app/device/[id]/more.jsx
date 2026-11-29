import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../../state/AppState';
import { colors, formatDateTime } from '../../../state/status';
import { useContentStyle } from '../../../components/ui';
import IconBadge from '../../../components/IconBadge';
import ShareLinkModal from '../../../components/ShareLinkModal';
import { commandGroups, commandKey, trackerName } from '../../../state/trackerCommands';
import { rightsOf } from '../../../state/role';

// More: every function of one vehicle. First the engine cut / restore, then reports, then all the
// functions of this tracker (detected from its protocol), then vehicle and app settings.
const groupColors = ['amber', 'blue', 'purple', 'sky', 'teal', 'indigo', 'pink', 'slate'];

export default function More() {
  const { id } = useLocalSearchParams();
  const deviceId = Number(id);
  const { deviceById, positionOf, user } = useApp();
  const rights = rightsOf(user);
  const device = deviceById(deviceId);
  const contentStyle = useContentStyle();
  const [sharing, setSharing] = useState(false);
  if (!device) return null;

  const position = positionOf(deviceId);
  const go = (path) => () => router.push(path);
  const command = (item) => go(`/device/${deviceId}/commands?cmd=${commandKey(item)}`);
  const groups = rights.commands
    ? commandGroups(device, position)
        .filter((g) => g.title !== 'Custom' && rights.commandGroup(g.category))
        .map((g) => ({ ...g, items: g.items.filter((i) => rights.fuelCut || !i.danger) }))
        .filter((g) => g.items.length)
    : [];
  // the engine group (G19S "Control", MV710G "Fuel / engine (relay)") goes on top
  const engineGroup = groups.find((g) => g.items.some((i) => i.danger));
  const engineItems = engineGroup ? engineGroup.items : [];

  const sections = [
    {
      title: 'Reports',
      items: [
        ...(rights.can('playback')
          ? [
              ['route', 'Playback', 'blue', go(`/device/${deviceId}/playback`)],
              ['timeline', 'Trips', 'teal', go(`/device/${deviceId}/trips`)],
              ['local-parking', 'Parking', 'indigo', go(`/device/${deviceId}/trips`)],
              ['insights', 'Summary', 'purple', go('/reports')],
              ['speed', 'Mileage', 'sky', go('/reports')],
            ]
          : []),
        ['notifications-active', 'Alerts', 'red', go('/(tabs)/alerts')],
        ...(rights.can('geofences') ? [['fence', 'Geo-fence', 'amber', go(`/geofences?deviceId=${deviceId}`)]] : []),
        ...(rights.can('share') ? [['share-location', 'Share location', 'pink', () => setSharing(true)]] : []),
      ],
    },
    ...groups
      .filter((g) => g !== engineGroup)
      .map((g, i) => ({
        title: g.title,
        items: g.items.map((item) => [item.icon, item.label, item.danger ? 'red' : groupColors[i % groupColors.length], command(item)]),
      })),
    rights.editVehicles && {
      title: 'Vehicle settings',
      items: [
        ['edit', 'Name & SIM', 'slate', go(`/devices?id=${deviceId}`)],
        ['directions-car', 'Icon & colour', 'slate', go(`/devices?id=${deviceId}`)],
        ['security', 'Theft alert', 'slate', go(`/devices?id=${deviceId}`)],
        ['chat', 'WhatsApp & SMS numbers', 'green', go(`/devices?id=${deviceId}`)],
      ],
    },
    {
      title: 'App',
      items: [
        ...(rights.can('alerts') ? [['notifications', 'Alert settings', 'slate', go('/alert-settings')]] : []),
        ['dashboard-customize', 'Layout & theme', 'slate', go('/appearance')],
        ['summarize', 'Fleet overview', 'slate', go('/overview')],
        ['bug-report', 'Diagnostics', 'slate', go('/diagnostics')],
      ],
    },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={contentStyle}>
      <Pressable style={styles.hero} onPress={go(`/devices?id=${deviceId}`)}>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroName} numberOfLines={1}>{device.name}</Text>
          <Text style={styles.heroSub}>{`${trackerName(device, position)} • ${device.uniqueId}`}</Text>
          {device.expirationTime ? <Text style={styles.heroSub}>{`Expires ${formatDateTime(device.expirationTime, false)}`}</Text> : null}
        </View>
        <Text style={styles.heroLink}>Details ›</Text>
      </Pressable>

      {engineItems.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Engine</Text>
          <View style={styles.engineRow}>
            {engineItems.map((item) => (
              <Pressable key={item.label} style={[styles.engine, item.danger ? styles.engineCut : styles.engineOn]} onPress={command(item)}>
                <IconBadge icon={item.icon} color={item.danger ? 'red' : 'green'} size={46} />
                <Text style={[styles.engineText, { color: item.danger ? '#B91C1C' : '#15803D' }]} numberOfLines={2}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {sections.filter(Boolean).map((section) => (
        <View key={section.title} style={styles.card}>
          <Text style={styles.cardTitle}>{section.title}</Text>
          <View style={styles.grid}>
            {section.items.map(([icon, label, color, onPress]) => (
              <Pressable key={label} style={styles.item} onPress={onPress}>
                <IconBadge icon={icon} color={color} size={54} />
                <Text style={styles.itemText} numberOfLines={3}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}

      {rights.commands && <Pressable style={styles.commands} onPress={go(`/device/${deviceId}/commands`)}>
        <IconBadge icon="terminal" color="slate" size={40} />
        <Text style={styles.commandsText}>All commands and tracker replies</Text>
        <MaterialIcons name="chevron-right" size={26} color={colors.muted} />
      </Pressable>}
      <ShareLinkModal device={device} visible={sharing} onClose={() => setSharing(false)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.teal, borderRadius: 18, padding: 18 },
  heroName: { fontSize: 22, fontWeight: '800', color: '#FFF' },
  heroSub: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  heroLink: { fontSize: 14, fontWeight: '700', color: '#FFF' },
  card: { backgroundColor: colors.card, borderRadius: 18, padding: 14 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 8 },
  engineRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  engine: { flexGrow: 1, flexBasis: '30%', alignItems: 'center', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 6, borderWidth: 1 },
  engineCut: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  engineOn: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  engineText: { marginTop: 6, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  item: { width: '25%', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2 },
  itemText: { marginTop: 5, fontSize: 11.5, color: colors.text, textAlign: 'center', fontWeight: '600' },
  commands: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 14 },
  commandsText: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.text },
});
