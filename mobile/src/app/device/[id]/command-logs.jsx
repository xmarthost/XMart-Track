import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Share, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { api } from '../../../api/server';
import { useApp } from '../../../state/AppState';
import { colors, formatDateTime } from '../../../state/status';
import { logsUrl, statusOf } from '../../../state/commandLog';
import { useContentStyle } from '../../../components/ui';

// Command Logs: every command sent to this tracker (also ones whose reply was shown at once) with
// who sent it, its status and the tracker's reply. Opened from the button at the top of Commands.
export default function CommandLogs() {
  const { id } = useLocalSearchParams();
  const deviceId = Number(id);
  const { deviceById } = useApp();
  const device = deviceById(deviceId);
  const contentStyle = useContentStyle();
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const load = useCallback(async () => {
    try {
      setLogs(await api(logsUrl(deviceId, 100)));
      setError(null);
    } catch (e) {
      setError(String(e.message || e));
    }
  }, [deviceId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000); // replies that arrive while the screen is open
    return () => clearInterval(timer);
  }, [load]);

  const row = (label, value, opts = {}) => (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text selectable={opts.selectable} style={[styles.value, opts.style]}>{value || '--'}</Text>
    </View>
  );

  const renderItem = ({ item }) => {
    const status = statusOf(item);
    return (
      <View style={styles.card}>
        {row('Name', item.name)}
        {row('IMEI', device?.uniqueId)}
        {row('Content', item.content, { selectable: true, style: styles.mono })}
        {row('Send time', formatDateTime(item.sendTime, false))}
        {row('Send account', item.account)}
        {row('Status', status.label, { style: { color: status.color, fontWeight: '800' } })}
        {row('Response', item.response, { selectable: true, style: styles.mono })}
        {item.response ? (
          <View style={styles.tools}>
            <Pressable
              style={styles.tool}
              onPress={async () => {
                await Clipboard.setStringAsync(item.response);
                setCopiedId(item.id);
              }}
            >
              <MaterialIcons name={copiedId === item.id ? 'check' : 'content-copy'} size={15} color={colors.teal} />
              <Text style={styles.toolText}>{copiedId === item.id ? 'Copied' : 'Copy'}</Text>
            </Pressable>
            <Pressable
              style={styles.tool}
              onPress={() => Share.share({ message: `${device?.name || ''} • ${item.name}\n${item.response}` }).catch(() => {})}
            >
              <MaterialIcons name="share" size={15} color={colors.teal} />
              <Text style={styles.toolText}>Share</Text>
            </Pressable>
          </View>
        ) : null}
        {row('Response time', item.responseTime ? formatDateTime(item.responseTime, false) : '')}
      </View>
    );
  };

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={contentStyle}
      data={logs || []}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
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
      ListHeaderComponent={<Text style={styles.title}>{`${device?.name || ''} • ${device?.uniqueId || ''}`}</Text>}
      ListEmptyComponent={
        <Text style={styles.empty}>{error || (logs ? 'No commands sent yet.' : 'Loading…')}</Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  title: { textAlign: 'center', color: colors.muted, fontWeight: '600', marginBottom: 2 },
  card: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 9 },
  label: { color: colors.muted, fontSize: 14 },
  value: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 14 },
  mono: { fontFamily: 'monospace', fontSize: 13 },
  tools: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: -2, marginBottom: 4 },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  toolText: { fontSize: 12, fontWeight: '700', color: colors.teal },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40 },
});
