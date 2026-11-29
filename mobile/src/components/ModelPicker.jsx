import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { findModel, models, searchModels } from '../state/trackerSetup';

// Tracker model field: tap to open a searchable list of every supported model (brand, model or protocol).
export default function ModelPicker({ value, onChange }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchModels(query, 120), [query]);
  const current = findModel(value);
  return (
    <>
      <Pressable style={styles.field} onPress={() => setOpen(true)}>
        <MaterialIcons name="memory" size={22} color={colors.teal} />
        <View style={{ flex: 1 }}>
          <Text style={styles.value} numberOfLines={1}>{current ? current.name : value || 'Choose the tracker model'}</Text>
          {current ? <Text style={styles.sub}>{`Protocol ${current.protocol}${current.port ? ` • port ${current.port}` : ''}`}</Text> : null}
        </View>
        <MaterialIcons name="search" size={22} color={colors.muted} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[styles.sheet, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
          <View style={styles.head}>
            <Pressable onPress={() => setOpen(false)} hitSlop={12}>
              <MaterialIcons name="arrow-back" size={24} color={colors.text} />
            </Pressable>
            <Text style={styles.title}>Tracker model</Text>
          </View>
          <View style={styles.search}>
            <MaterialIcons name="search" size={20} color={colors.muted} />
            <TextInput
              style={styles.input}
              autoFocus
              placeholder={`Search ${models.length} models: G19S, MV710G, FMB920, GT06…`}
              placeholderTextColor="#94A3B8"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
          </View>
          {!query && <Text style={styles.hint}>Most used</Text>}
          <FlatList
            data={results}
            keyExtractor={(m) => `${m.name}|${m.protocol}`}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                style={styles.row}
                onPress={() => {
                  onChange(item.name);
                  setOpen(false);
                  setQuery('');
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{item.name}</Text>
                  <Text style={styles.sub}>
                    {item.protocol === 'clone'
                      ? 'Clone – several protocols'
                      : item.protocol === 'relay'
                        ? 'Bluetooth tag – not supported'
                        : `Protocol ${item.protocol} • port ${item.port}`}
                  </Text>
                </View>
                {current?.name === item.name && <MaterialIcons name="check" size={22} color={colors.teal} />}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={styles.hint}>No model found. Try only the model number, e.g. "903".</Text>}
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, backgroundColor: colors.card },
  value: { fontSize: 16, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  sheet: { flex: 1, backgroundColor: colors.background },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 19, fontWeight: '800', color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, paddingVertical: 11, fontSize: 15, color: colors.text },
  hint: { color: colors.muted, fontWeight: '700', marginHorizontal: 16, marginTop: 12, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.card },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
});
