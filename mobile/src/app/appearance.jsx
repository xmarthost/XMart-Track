import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { saveTheme, setLayout, themeId, themes, useLayout } from '../state/theme';
import { chooseMapStyle, getMapState } from '../map/mapState';
import { Button, SwitchRow, ui, useContentStyle } from '../components/ui';
import { apiJson } from '../api/server';
import { useApp } from '../state/AppState';

const layoutInfo = [
  { id: 'classic', name: 'Classic', icon: 'map', who: 'Like common tracking apps', text: 'List and Map tabs, buttons on both sides, big vehicle card with all details.' },
  { id: 'pro', name: 'Navigator', icon: 'explore', who: 'Full control with icons', text: 'Full-screen map with a small card on top, a details popup on the car, five big buttons (Track, Playback, Geo-fence, Commands, More) and a More page with every function.' },
  { id: 'fullmap', name: 'Explorer', icon: 'fullscreen', who: 'Everyone who wants a big map', text: 'Map on the whole screen, options in a bar at the bottom, small vehicle card.' },
  { id: 'dashboard', name: 'Command Center', icon: 'space-dashboard', who: 'Owners and fleet managers', text: "Today's km, engine time, top speed and alerts, moving / parked / offline counts and the fleet list over the map." },
  { id: 'split', name: 'Fleet Desk', icon: 'vertical-split', who: 'Office, tablet', text: 'Map and fleet list together; side by side when the phone is turned.' },
  { id: 'simple', name: 'Easy Drive', icon: 'touch-app', who: 'Elders, drivers', text: 'Big cards, big status and big buttons: Map, Share, Playback.' },
];

// little picture of each layout
function Preview({ id }) {
  const block = (style) => <View style={[{ backgroundColor: colors.border, borderRadius: 3 }, style]} />;
  const map = (style) => <View style={[{ backgroundColor: '#BFE3D0', borderRadius: 3 }, style]} />;
  return (
    <View style={styles.preview}>
      {id === 'classic' && (<>{map({ flex: 1 })}{block({ height: 14, marginTop: 3 })}</>)}
      {id === 'pro' && (<>{block({ height: 12, marginBottom: 3 })}{map({ flex: 1 })}<View style={{ flexDirection: 'row', gap: 2, marginTop: 3 }}>{['#8B5CF6', '#3B82F6', '#F59E0B', '#16A34A', '#64748B'].map((c) => <View key={c} style={{ flex: 1, height: 9, borderRadius: 2, backgroundColor: c }} />)}</View></>)}
      {id === 'fullmap' && (<>{map({ flex: 1 })}<View style={{ position: 'absolute', left: 6, right: 6, bottom: 6, height: 10, borderRadius: 4, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }} /></>)}
      {id === 'dashboard' && (
        <>
          <View style={{ flexDirection: 'row', gap: 3 }}>{block({ flex: 1, height: 10 })}{block({ flex: 1, height: 10 })}</View>
          {map({ flex: 1, marginVertical: 3 })}
          {block({ height: 10 })}
        </>
      )}
      {id === 'split' && (<>{map({ flex: 1, marginBottom: 3 })}{block({ height: 8, marginBottom: 2 })}{block({ height: 8 })}</>)}
      {id === 'simple' && (<>{block({ flex: 1, marginBottom: 3 })}<View style={{ flexDirection: 'row', gap: 3 }}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, height: 12, borderRadius: 3, backgroundColor: colors.teal }} />)}</View></>)}
    </View>
  );
}

// the line drawn behind a driving vehicle on the live map: per account, off by default, own colour
export const TRAIL_COLORS = ['#22C55E', '#2563EB', '#DC2626', '#F59E0B', '#7C3AED', '#0EA5A4', '#111827', '#EC4899'];
function LiveTrailSetting() {
  const { user, setUser } = useApp();
  const on = Boolean(user?.attributes?.['xm.liveTrail']);
  const color = user?.attributes?.['xm.liveTrailColor'] || TRAIL_COLORS[0];
  const save = async (changes) => {
    const attributes = { ...user.attributes, ...changes };
    if (!attributes['xm.liveTrail']) delete attributes['xm.liveTrail'];
    setUser({ ...user, attributes });
    try {
      setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
    } catch (e) {
      Alert.alert('Live line', String(e.message || e));
    }
  };
  return (
    <>
      <Text style={styles.section}>Live route line</Text>
      <View style={[ui.card, { padding: 14 }]}>
        <SwitchRow label="Show the line behind a driving vehicle" value={on} onValueChange={(v) => save({ 'xm.liveTrail': v })} />
        <Text style={ui.help}>The line on the live map where the vehicle has driven. Playback always shows its route.</Text>
        {on && (
          <>
            <Text style={[ui.label, { marginTop: 12 }]}>Line colour</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
              {TRAIL_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => save({ 'xm.liveTrailColor': c })}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, borderWidth: c === color ? 4 : 1, borderColor: c === color ? colors.text : colors.border }}
                />
              ))}
            </View>
          </>
        )}
      </View>
    </>
  );
}

export default function Appearance() {
  const { first } = useLocalSearchParams();
  const contentStyle = useContentStyle();
  const layout = useLayout();
  const [theme, setTheme] = useState(themeId);

  const pickTheme = (id) => {
    setTheme(id);
    saveTheme(id).catch(() => {});
    // a dark map fits the dark theme; back to the Google map when leaving it
    const map = getMapState().chosen;
    if (themes[id].dark && map !== 'freeDark') chooseMapStyle('freeDark');
    else if (!themes[id].dark && map === 'freeDark') chooseMapStyle('googleRoad');
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle}>
      {first ? <Stack.Screen options={{ title: 'Choose your layout', headerBackVisible: false }} /> : null}
      {first ? (
        <Text style={styles.intro}>How should XMart Track look? You can change it any time from the button at the top of Monitor.</Text>
      ) : null}
      <Text style={styles.section}>Layout</Text>
      {layoutInfo.map((item) => {
        const active = layout === item.id || (item.id === 'classic' && layout === 'list');
        return (
          <Pressable key={item.id} style={[styles.card, active && styles.cardActive]} onPress={() => setLayout(item.id)}>
            <Preview id={item.id} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MaterialIcons name={item.icon} size={18} color={colors.teal} />
                <Text style={styles.name}>{item.name}</Text>
              </View>
              <Text style={styles.who}>{item.who}</Text>
              <Text style={styles.text}>{item.text}</Text>
            </View>
            <MaterialIcons name={active ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={active ? colors.teal : colors.muted} />
          </Pressable>
        );
      })}

      <Text style={styles.section}>Theme</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {Object.entries(themes).map(([id, t]) => {
          const active = theme === id;
          return (
            <Pressable key={id} style={[styles.theme, { backgroundColor: t.background }, active && styles.cardActive]} onPress={() => pickTheme(id)}>
              <View style={[styles.themeHeader, { backgroundColor: t.header }]} />
              <View style={[styles.themeCard, { backgroundColor: t.card }]}>
                <View style={{ height: 6, width: '70%', borderRadius: 3, backgroundColor: t.text, opacity: 0.8 }} />
                <View style={{ height: 6, width: '45%', borderRadius: 3, backgroundColor: t.teal, marginTop: 5 }} />
              </View>
              <Text style={[styles.themeName, { color: t.text }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {theme !== themeId && (
        <View style={styles.notice}>
          <MaterialIcons name="restart-alt" size={20} color={colors.amber} />
          <Text style={styles.noticeText}>Close XMart Track and open it again to see the new theme.</Text>
        </View>
      )}

      {!first && <LiveTrailSetting />}

      {first ? <Button title="Continue" icon="check" style={{ marginTop: 16 }} onPress={() => {
            setLayout(layout);
            router.replace('/(tabs)');
          }} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  intro: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  section: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', marginTop: 6 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 12, borderWidth: 2, borderColor: 'transparent' },
  cardActive: { borderColor: colors.teal },
  preview: { width: 52, height: 78, borderRadius: 8, borderWidth: 1, borderColor: colors.border, padding: 4, backgroundColor: colors.background },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  who: { fontSize: 12, fontWeight: '700', color: colors.teal, marginTop: 2 },
  text: { fontSize: 13, color: colors.muted, marginTop: 2 },
  theme: { width: '47.5%', borderRadius: 16, padding: 8, borderWidth: 2, borderColor: colors.border },
  themeHeader: { height: 14, borderRadius: 4, marginBottom: 6, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
  themeCard: { borderRadius: 6, padding: 8 },
  themeName: { fontWeight: '800', textAlign: 'center', marginTop: 8 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 12, padding: 12 },
  noticeText: { flex: 1, color: colors.text, fontWeight: '600' },
});
