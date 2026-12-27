import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { roadApi } from '../api/road';
import { colors } from '../state/status';
import { Button, Chips, Field, SwitchRow, ui } from './ui';

const KINDS = [
  { value: 'pole', label: 'Pole' },
  { value: 'gantry', label: 'Gantry' },
  { value: 'dome', label: 'Dome' },
];

// the phone's own position (high accuracy) and the direction it moves / points to (degrees, -1 = unknown)
async function here() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('Location permission is off for XMart Track.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
  const c = position.coords;
  let heading = c.heading != null && c.heading >= 0 && (c.speed || 0) > 2 ? c.heading : -1;
  if (heading < 0) {
    try {
      const compass = await Promise.race([Location.getHeadingAsync(), new Promise((resolve) => setTimeout(() => resolve(null), 4000))]);
      const value = compass ? (compass.trueHeading >= 0 ? compass.trueHeading : compass.magHeading) : -1;
      if (value != null && value >= 0) heading = value;
    } catch {
      // no compass
    }
  }
  return { latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy, heading: heading >= 0 ? Math.round(heading) : -1 };
}

const compassName = (deg) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8];

const Sheet = ({ visible, onClose, title, children }) => {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <MaterialIcons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 520 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// a full-screen camera to take one photo of the Safe City camera
function PhotoTaker({ visible, onClose, onPhoto }) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef(null);
  const [busy, setBusy] = useState(false);
  const shoot = async () => {
    setBusy(true);
    try {
      const picture = await camera.current?.takePictureAsync({ quality: 0.5 });
      if (picture?.uri) onPhoto(picture.uri);
    } catch {
      // no photo
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {permission?.granted ? (
          <CameraView ref={camera} style={{ flex: 1 }} facing="back" />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <Button title="Allow camera" icon="photo-camera" onPress={requestPermission} />
          </View>
        )}
        <View style={[styles.shootBar, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <Button title="Back" outline color="#FFF" onPress={onClose} style={{ flex: 1, backgroundColor: 'transparent' }} />
          <Button title="Take photo" icon="photo-camera" onPress={shoot} loading={busy} disabled={!permission?.granted} style={{ flex: 1 }} />
        </View>
      </View>
    </Modal>
  );
}

// Map buttons for road alerts: "Police check" and "Report camera" for everyone (shared with all XMart drivers),
// and "Camera here" for the administrator: saves a Safe City camera at the phone's own GPS point.
export default function RoadMapButtons({ admin, top = 14, left = 14 }) {
  const [sheet, setSheet] = useState(null); // 'police' | 'camera' | 'add'
  const [spot, setSpot] = useState(null);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // admin camera form
  const [kind, setKind] = useState('pole');
  const [both, setBoth] = useState(false);
  const [limit, setLimit] = useState('');
  const [important, setImportant] = useState(false);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const [camOpen, setCamOpen] = useState(false);

  const open = async (which) => {
    setSheet(which);
    setSpot(null);
    setError('');
    setFinding(true);
    if (which === 'add') {
      setKind('pole');
      setBoth(false);
      setLimit('');
      setImportant(false);
      setNote('');
      setPhoto(null);
    }
    try {
      setSpot(await here());
    } catch (e) {
      setError(e?.message || 'No GPS position. Try again outside.');
    } finally {
      setFinding(false);
    }
  };
  const close = () => setSheet(null);

  const sendReport = async () => {
    if (!spot) return;
    setSaving(true);
    try {
      await roadApi.report({ type: sheet, latitude: spot.latitude, longitude: spot.longitude, heading: spot.heading, note: '' });
      close();
      Alert.alert(
        'Thanks',
        sheet === 'police' ? 'Shared with XMart drivers for 3 hours.' : 'Thanks, the camera is checked and then shared with every driver.',
      );
    } catch (e) {
      setError(`Not sent: ${e?.message || 'try again'}`);
    } finally {
      setSaving(false);
    }
  };

  const saveCamera = async () => {
    if (!spot) return;
    setSaving(true);
    try {
      const saved = await roadApi.addPoint({
        type: 'camera',
        latitude: spot.latitude,
        longitude: spot.longitude,
        heading: both ? -1 : spot.heading,
        limit: Number(limit) > 0 ? Math.round(Number(limit)) : 0,
        important,
        kind,
        note: note.trim(),
      });
      let photoNote = '';
      if (photo && saved?.id) {
        try {
          await roadApi.photo(saved.id, photo);
        } catch {
          photoNote = ' The photo was not uploaded.';
        }
      }
      close();
      Alert.alert('Camera saved', `Every XMart vehicle is warned here from now on.${photoNote}`);
    } catch (e) {
      setError(`Not saved: ${e?.message || 'try again'}`);
    } finally {
      setSaving(false);
    }
  };

  const where = finding ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 }}>
      <ActivityIndicator color={colors.teal} />
      <Text style={ui.help}>Finding your exact position…</Text>
    </View>
  ) : spot ? (
    <Text style={ui.help}>
      {`Your position: ${spot.latitude.toFixed(5)}, ${spot.longitude.toFixed(5)} (±${Math.round(spot.accuracy || 0)} m)${spot.heading >= 0 ? `, facing ${compassName(spot.heading)}` : ''}`}
    </Text>
  ) : null;

  return (
    <>
      <View style={[styles.column, { top, left }]} pointerEvents="box-none">
        {admin ? (
          <Pressable style={[styles.pill, { backgroundColor: colors.teal }]} onPress={() => open('add')} accessibilityLabel="Camera here">
            <MaterialIcons name="photo-camera" size={20} color="#FFF" />
            <Text style={[styles.pillText, { color: '#FFF' }]}>Camera here</Text>
          </Pressable>
        ) : null}
        <Pressable style={styles.pill} onPress={() => open('police')} accessibilityLabel="Police check">
          <MaterialIcons name="local-police" size={20} color="#1D4ED8" />
          <Text style={styles.pillText}>Police check</Text>
        </Pressable>
        <Pressable style={styles.pill} onPress={() => open('camera')} accessibilityLabel="Report camera">
          <MaterialCommunityIcons name="cctv" size={20} color="#DC2626" />
          <Text style={styles.pillText}>Report camera</Text>
        </Pressable>
      </View>

      <Sheet visible={sheet === 'police' || sheet === 'camera'} onClose={close} title={sheet === 'police' ? 'Police speed check here?' : 'Safe City camera here?'}>
        <Text style={[ui.help, { marginBottom: 6 }]}>
          {sheet === 'police'
            ? 'Other XMart drivers near this place are told to keep to the speed limit for the next 3 hours.'
            : 'The administrator checks it, then every XMart driver is warned here.'}
        </Text>
        {where}
        {error ? <Text style={[ui.help, { color: '#DC2626' }]}>{error}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button title="Cancel" outline onPress={close} style={{ flex: 1 }} />
          <Button title="Share" icon="send" onPress={sendReport} loading={saving} disabled={!spot} style={{ flex: 1 }} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'add'} onClose={close} title="Safe City camera here">
        {where}
        {error ? <Text style={[ui.help, { color: '#DC2626' }]}>{error}</Text> : null}
        <Text style={[ui.label, { marginTop: 8 }]}>Kind</Text>
        <Chips options={KINDS} value={kind} onChange={setKind} />
        <Text style={[ui.label, { marginTop: 10 }]}>Facing</Text>
        <Chips
          options={[
            { value: false, label: spot?.heading >= 0 ? `This road direction (${compassName(spot.heading)})` : 'This road direction' },
            { value: true, label: 'Both directions' },
          ]}
          value={both}
          onChange={setBoth}
        />
        {spot && spot.heading < 0 && !both ? <Text style={ui.help}>No direction found: it is saved for both directions.</Text> : null}
        <Field label="Speed limit (km/h, optional)" value={limit} onChangeText={(v) => setLimit(v.replace(/\D/g, ''))} keyboardType="number-pad" />
        <SwitchRow label="Important (always told: red light / e-challan chowk)" value={important} onValueChange={setImportant} />
        <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Canal Road, near Mall underpass" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
          {photo ? <Image source={{ uri: photo }} style={{ width: 64, height: 64, borderRadius: 8 }} /> : null}
          <Button title={photo ? 'New photo' : 'Photo (optional)'} icon="photo-camera" outline onPress={() => setCamOpen(true)} style={{ flex: 1 }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Button title="Cancel" outline onPress={close} style={{ flex: 1 }} />
          <Button title="Save camera" icon="check" onPress={saveCamera} loading={saving} disabled={!spot} style={{ flex: 1 }} />
        </View>
        <PhotoTaker
          visible={camOpen}
          onClose={() => setCamOpen(false)}
          onPhoto={(uri) => {
            setPhoto(uri);
            setCamOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

const shadow = { elevation: 4, shadowColor: '#0F172A', shadowOpacity: 0.15, shadowRadius: 6 };

const styles = StyleSheet.create({
  column: { position: 'absolute', gap: 8, alignItems: 'flex-start' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 19, backgroundColor: colors.card, ...shadow },
  pillText: { fontSize: 13, fontWeight: '700', color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 16, paddingTop: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  sheetTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text },
  shootBar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: '#000' },
});
