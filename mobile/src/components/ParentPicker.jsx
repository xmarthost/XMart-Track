import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';

// "Customer" (parent) field of the Add Customer form: the new account goes under the chosen customer
// (the dealer's own name = directly under the dealer). A short search and a scrolling list.
export default function ParentPicker({ visible, me, customers, value, onChange, onClose, title = 'Choose customer', meText = 'Me (directly under my account)' }) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customers
      .filter((c) => !q || `${c.name} ${c.email} ${c.phone || ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    return q ? list : [{ id: 0, name: me.name, email: meText }, ...list];
  }, [customers, query, me]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.handle} />
        <Text style={styles.heading}>{title}</Text>
        <View style={styles.search}>
          <MaterialIcons name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search customer"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <MaterialIcons name="close" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <FlatList
          data={rows}
          keyExtractor={(c) => String(c.id)}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const active = item.id === value;
            return (
              <Pressable
                style={[styles.row, active && styles.rowActive]}
                onPress={() => {
                  onChange(item.id);
                  onClose();
                }}
              >
                <View style={[styles.icon, { backgroundColor: item.id === 0 ? `${colors.teal}22` : colors.subtle }]}>
                  <MaterialIcons name={item.id === 0 ? 'storefront' : 'person'} size={20} color={item.id === 0 ? colors.teal : colors.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.sub} numberOfLines={1}>{item.email}</Text>
                </View>
                {active && <MaterialIcons name="check-circle" size={22} color={colors.teal} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={<Text style={styles.empty}>No customer found</Text>}
        />
      </View>
    </Modal>
  );
}

// A form field that shows the chosen customer and opens the searchable list (Add Customer, Add a Tracker,
// Transfer Device)
export function CustomerField({ me, customers, value, onChange, title, meText, meName }) {
  const [open, setOpen] = useState(false);
  const chosen = value ? customers.find((c) => c.id === value) : null;
  return (
    <>
      <Pressable style={styles.field} onPress={() => setOpen(true)}>
        <MaterialIcons name={chosen ? 'person' : 'storefront'} size={20} color={colors.teal} />
        <Text style={styles.fieldText} numberOfLines={1}>
          {chosen ? chosen.name : meName || me.name}
        </Text>
        <MaterialIcons name="expand-more" size={22} color={colors.muted} />
      </Pressable>
      <ParentPicker
        visible={open}
        me={meName ? { ...me, name: meName } : me}
        customers={customers}
        value={value || 0}
        onChange={onChange}
        onClose={() => setOpen(false)}
        title={title}
        meText={meText}
      />
    </>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, height: 48, backgroundColor: colors.card },
  fieldText: { flex: 1, fontSize: 15, color: colors.text, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: '#0006' },
  sheet: { maxHeight: '80%', backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 14, paddingTop: 8 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 8 },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 10 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.subtle, borderRadius: 14, paddingHorizontal: 12, height: 46, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12 },
  rowActive: { backgroundColor: `${colors.teal}14` },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12.5, color: colors.muted, marginTop: 1 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 20 },
});
