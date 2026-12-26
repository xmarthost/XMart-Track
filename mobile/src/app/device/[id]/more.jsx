import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiJson } from '../../../api/server';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useApp } from '../../../state/AppState';
import { colors, formatDateTime } from '../../../state/status';
import { Button, ui, useContentStyle } from '../../../components/ui';
import IconBadge from '../../../components/IconBadge';
import ShareLinkModal from '../../../components/ShareLinkModal';
import { commandGroups, commandKey, trackerName } from '../../../state/trackerCommands';
import { isAdmin, rightsOf } from '../../../state/role';

// More: every function of one vehicle. First the engine cut / restore, then reports, then all the
// functions of this tracker (detected from its protocol), then vehicle and app settings.
const groupColors = ['amber', 'blue', 'purple', 'sky', 'teal', 'indigo', 'pink', 'slate'];

export default function More() {
  const { id } = useLocalSearchParams();
  const deviceId = Number(id);
  const { deviceById, positionOf, user, refresh } = useApp();
  const insets = useSafeAreaInsets();
  const [speedOpen, setSpeedOpen] = useState(false);
  const [speedText, setSpeedText] = useState('');
  const [speedMessage, setSpeedMessage] = useState('');
  const [speedSaved, setSpeedSaved] = useState(null);
  const rights = rightsOf(user);
  const adminUser = isAdmin(user);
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
  const stopItem = engineItems.find((i) => i.danger);
  const resumeItem = engineItems.find((i) => !i.danger);
  // the tracker reports its relay in every status message ("blocked"), also after a command sent by SMS
  const blocked = position?.attributes?.blocked;
  const engineButton = blocked === true ? resumeItem || stopItem : stopItem || resumeItem;
  const limitKnots = speedSaved ?? device.attributes?.speedLimit;
  const limitKmh = limitKnots ? Math.round(limitKnots * 1.852) : null;

  const openSpeed = () => {
    setSpeedText(limitKmh ? String(limitKmh) : '');
    setSpeedMessage('');
    setSpeedOpen(true);
  };
  const saveSpeed = async () => {
    const kmh = Number(speedText || 0);
    const attributes = { ...(device.attributes || {}) };
    if (kmh > 0) attributes.speedLimit = Math.round((kmh / 1.852) * 100) / 100;
    else delete attributes.speedLimit;
    try {
      await apiJson(`api/devices/${device.id}`, 'PUT', { ...device, attributes });
      setSpeedSaved(attributes.speedLimit || 0);
      setSpeedOpen(false);
      refresh?.();
    } catch (error) {
      setSpeedMessage(`Not saved: ${error?.message || 'try again'}`);
    }
  };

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
        ['edit', 'Name & SIM card', 'slate', go(`/devices?id=${deviceId}`)],
        ['directions-car', 'Vehicle icon', 'slate', go(`/devices?id=${deviceId}`)],
        ['security', 'Theft alert', 'slate', go(`/devices?id=${deviceId}`)],
        ['chat', 'Alert numbers', 'green', go(`/devices?id=${deviceId}`)],
      ],
    },
    {
      title: 'App',
      items: [
        ['dashboard-customize', 'Map & Display', 'slate', go('/appearance')],
        ['summarize', 'Fleet Overview', 'slate', go('/overview')],
        ...(adminUser ? [['bug-report', 'Diagnostics', 'slate', go('/diagnostics')]] : []),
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

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Engine</Text>
        {engineButton ? (
          <Text style={[styles.status, { color: blocked === true ? '#B91C1C' : blocked === false ? '#15803D' : colors.muted }]}>
            {blocked === true ? 'Status: fuel cut (engine stopped)' : blocked === false ? 'Status: normal (engine allowed)' : 'Status: not reported by this tracker'}
          </Text>
        ) : null}
        <View style={styles.engineRow}>
          {engineButton ? (
            <Pressable style={[styles.engine, engineButton.danger ? styles.engineCut : styles.engineOn]} onPress={command(engineButton)}>
              <IconBadge icon={engineButton.icon} color={engineButton.danger ? 'red' : 'green'} size={46} />
              <Text style={[styles.engineText, { color: engineButton.danger ? '#B91C1C' : '#15803D' }]} numberOfLines={2}>{engineButton.label}</Text>
            </Pressable>
          ) : null}
          <Pressable style={[styles.engine, styles.engineSpeed]} onPress={openSpeed}>
            <IconBadge icon="speed" color="red" size={46} />
            <Text style={[styles.engineText, { color: '#B91C1C' }]} numberOfLines={2}>
              {limitKmh ? `Speed limit ${limitKmh} km/h` : 'Set speed limit'}
            </Text>
          </Pressable>
        </View>
        {engineButton && blocked === undefined && engineButton === stopItem && resumeItem ? (
          <Pressable onPress={command(resumeItem)} style={{ alignSelf: 'center', paddingTop: 10 }}>
            <Text style={{ color: '#15803D', fontWeight: '700' }}>{resumeItem.label}</Text>
          </Pressable>
        ) : null}
      </View>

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
      <Modal visible={speedOpen} transparent animationType="slide" onRequestClose={() => setSpeedOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSpeedOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
          <Text style={styles.cardTitle}>{`Speed limit • ${device.name}`}</Text>
          <Text style={ui.help}>Overspeed alert and voice alert when this vehicle drives faster. Empty = no limit.</Text>
          <TextInput
            style={[ui.input, { marginTop: 10 }]}
            value={speedText}
            onChangeText={(v) => setSpeedText(v.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            placeholder="km/h, e.g. 80"
            placeholderTextColor="#94A3B8"
            autoFocus
          />
          <View style={styles.speedChips}>
            {[60, 80, 100, 120].map((v) => (
              <Pressable key={v} style={styles.speedChip} onPress={() => setSpeedText(String(v))}>
                <Text style={{ fontWeight: '700', color: colors.text }}>{`${v}`}</Text>
              </Pressable>
            ))}
          </View>
          {speedMessage ? <Text style={[ui.help, { color: '#B91C1C' }]}>{speedMessage}</Text> : null}
          <Button title="Save" onPress={saveSpeed} />
        </View>
      </Modal>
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
  engineSpeed: { backgroundColor: '#FFF7F7', borderColor: '#FECACA' },
  status: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, gap: 8 },
  speedChips: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  speedChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  engineText: { marginTop: 6, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  item: { width: '25%', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2 },
  itemText: { marginTop: 5, fontSize: 11.5, color: colors.text, textAlign: 'center', fontWeight: '600' },
  commands: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 14 },
  commandsText: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.text },
});
