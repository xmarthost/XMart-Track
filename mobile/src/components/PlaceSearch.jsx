import { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';

// Big Pakistani cities: shown at once while typing (no internet lookup needed)
const CITIES = [
  ['Lahore', 31.5204, 74.3587], ['Karachi', 24.8607, 67.0011], ['Islamabad', 33.6844, 73.0479],
  ['Rawalpindi', 33.5651, 73.0169], ['Faisalabad', 31.4504, 73.135], ['Multan', 30.1575, 71.5249],
  ['Peshawar', 34.0151, 71.5249], ['Quetta', 30.1798, 66.975], ['Sialkot', 32.4945, 74.5229],
  ['Gujranwala', 32.1877, 74.1945], ['Hyderabad', 25.396, 68.3578], ['Bahawalpur', 29.3544, 71.6911],
  ['Sargodha', 32.0836, 72.6711], ['Sukkur', 27.7052, 68.8574], ['Abbottabad', 34.1688, 73.2215],
  ['Sheikhupura', 31.7167, 73.985], ['Gujrat', 32.5739, 74.079], ['Sahiwal', 30.6682, 73.1114],
  ['Okara', 30.8138, 73.4534], ['Kasur', 31.1187, 74.4507], ['Dera Ghazi Khan', 30.0459, 70.6403],
  ['Mardan', 34.1989, 72.0231], ['Rahim Yar Khan', 28.4202, 70.2952], ['Jhelum', 32.9425, 73.7257],
  ['Murree', 33.907, 73.3943], ['Mirpur (AJK)', 33.1478, 73.7517], ['Gwadar', 25.1264, 62.3225],
].map(([name, lat, lon]) => ({ name, lat, lon, city: true }));

// Search a city or place and move the map there (geofence editor). Cities from the list above;
// any other place (area, road, building) is looked up on OpenStreetMap when the user presses search.
export default function PlaceSearch({ onPick }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const q = query.trim().toLowerCase();
  const cities = q ? CITIES.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 4) : [];
  const list = [...cities, ...results.filter((r) => !cities.some((c) => c.name === r.name))].slice(0, 6);

  const search = async () => {
    if (!q) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query.trim())}`,
        { headers: { 'User-Agent': 'XMartTrack-App', 'Accept-Language': 'en' } },
      );
      const json = await response.json();
      const found = (json || []).map((r) => ({
        name: r.display_name,
        lat: Number(r.lat),
        lon: Number(r.lon),
        bbox: r.boundingbox ? r.boundingbox.map(Number) : null, // [south, north, west, east]
      }));
      setResults(found);
      if (!found.length) setError('Nothing found. Try a city or area name.');
    } catch {
      setError('Search needs internet. Pick a city from the list.');
    } finally {
      setBusy(false);
    }
  };

  const pick = (place) => {
    Keyboard.dismiss();
    setQuery('');
    setResults([]);
    setError(null);
    onPick(place);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.box}>
        <MaterialIcons name="search" size={20} color={colors.muted} />
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            setResults([]);
            setError(null);
          }}
          onSubmitEditing={search}
          returnKeyType="search"
          placeholder="Search city or place (e.g. Karachi)"
          placeholderTextColor="#94A3B8"
        />
        {busy ? (
          <ActivityIndicator size="small" color={colors.teal} />
        ) : query ? (
          <Pressable hitSlop={8} onPress={search}>
            <Text style={styles.go}>Search</Text>
          </Pressable>
        ) : null}
      </View>
      {(list.length > 0 || error) && (
        <View style={styles.results}>
          {list.map((place) => (
            <Pressable key={`${place.name}-${place.lat}`} style={styles.item} onPress={() => pick(place)}>
              <MaterialIcons name={place.city ? 'location-city' : 'place'} size={18} color={colors.teal} />
              <Text style={styles.itemText} numberOfLines={2}>{place.name}</Text>
            </Pressable>
          ))}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 10, left: 10, right: 10, zIndex: 5 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 },
  go: { color: colors.teal, fontWeight: '800' },
  results: { marginTop: 6, backgroundColor: colors.card, borderRadius: 14, paddingVertical: 4, elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  itemText: { flex: 1, color: colors.text, fontSize: 14 },
  error: { color: colors.muted, fontSize: 13, paddingHorizontal: 12, paddingVertical: 8 },
});
