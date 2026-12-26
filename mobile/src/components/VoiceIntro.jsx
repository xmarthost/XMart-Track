import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { loadPrefs, savePrefs } from '../state/snapshot';

// A small welcome card, shown once on each phone: the AI voice alerts can be set per vehicle.
export default function VoiceIntro({ user }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!user?.id) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      loadPrefs().then((p) => alive && !p.voiceIntroSeen && setShow(true));
    }, 2500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [user?.id]);

  const close = (go) => {
    setShow(false);
    savePrefs({ voiceIntroSeen: true });
    if (go) router.push('/voice-alerts');
  };

  return (
    <Modal visible={show} transparent animationType="fade" onRequestClose={() => close(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <View style={{ width: '100%', maxWidth: 360, backgroundColor: colors.card, borderRadius: 22, padding: 22, alignItems: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: `${colors.teal}1F`, alignItems: 'center', justifyContent: 'center' }}>
            <MaterialIcons name="record-voice-over" size={34} color={colors.teal} />
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', color: colors.text, marginTop: 14, textAlign: 'center' }}>
            AI voice alerts for your car
          </Text>
          <Text style={{ fontSize: 14, color: colors.muted, marginTop: 8, textAlign: 'center', lineHeight: 20 }}>
            Your phone can now speak alerts out loud: overspeed, geofence, engine on / off and alarms. Choose the cars
            you want to hear on this phone.
          </Text>
          <Pressable
            onPress={() => close(true)}
            style={{ marginTop: 18, backgroundColor: colors.teal, borderRadius: 14, paddingVertical: 13, alignSelf: 'stretch', alignItems: 'center' }}
          >
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 16 }}>Set up voice alerts</Text>
          </Pressable>
          <Pressable onPress={() => close(false)} style={{ marginTop: 10, padding: 8 }}>
            <Text style={{ color: colors.muted, fontWeight: '600' }}>Later</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
