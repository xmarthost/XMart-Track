import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, Chips, SwitchRow, ui, useContentStyle } from '../components/ui';
import { VOICE_TYPES, phoneVoice, speakSample } from '../state/voiceText';

const TYPES_KEY = 'xm.voice';
const LANGUAGE_KEY = 'xm.voiceLanguage';
const VOICE_NAMES = {
  ur: 'Urdu voice',
  hi: 'Hindi voice (speaks the Urdu words; this phone has no Urdu voice)',
  en: 'English voice',
};

// Voice alerts: the phone speaks the chosen alerts (also when the app is closed), so a driver hears the
// speed or a geofence alert without looking at the phone. Test buttons speak a sample right away.
export default function VoiceAlerts() {
  const { user, setUser } = useApp();
  const contentStyle = useContentStyle();
  const saved = String(user?.attributes?.[TYPES_KEY] || '').split(/[,\s]+/).filter(Boolean);
  const [types, setTypes] = useState(saved);
  const [language, setLanguage] = useState(user?.attributes?.[LANGUAGE_KEY] === 'en' ? 'en' : 'ur');
  const [voice, setVoice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    phoneVoice(language).then(setVoice);
  }, [language]);

  const toggle = (key, on) => setTypes(on ? [...new Set([...types, key])] : types.filter((t) => t !== key));

  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      const attributes = { ...user.attributes, [LANGUAGE_KEY]: language };
      if (types.length) attributes[TYPES_KEY] = types.join(',');
      else delete attributes[TYPES_KEY];
      const updated = await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes });
      setUser(updated);
      setMessage('Saved.');
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]}>
      <Card
        title="Speak alerts"
        subtitle="The phone speaks these alerts out loud, also when XMart Track is closed, like a navigator: the driver hears the speed or the geofence without looking at the phone."
      >
        {VOICE_TYPES.map((type) => (
          <View key={type.key} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <SwitchRow label={type.label} value={types.includes(type.key)} onValueChange={(on) => toggle(type.key, on)} />
            </View>
            <Pressable onPress={() => speakSample(type.key, language)} style={{ padding: 8, marginLeft: 4 }} accessibilityLabel={`Test ${type.label}`}>
              <MaterialIcons name="volume-up" size={24} color={colors.teal} />
            </Pressable>
          </View>
        ))}
        <Text style={[ui.help, { marginTop: 8 }]}>Tap the speaker to hear the line now (test). The real alert says your vehicle's name, speed and geofence.</Text>
      </Card>
      <Card title="Language">
        <Chips
          options={[
            { value: 'ur', label: 'Urdu' },
            { value: 'en', label: 'English' },
          ]}
          value={language}
          onChange={setLanguage}
        />
        {voice ? <Text style={[ui.help, { marginTop: 8 }]}>{`This phone: ${VOICE_NAMES[voice]}.`}</Text> : null}
        {language === 'ur' && voice === 'en' ? (
          <Text style={[ui.help, { marginTop: 4 }]}>No Urdu or Hindi voice on this phone: install one in Settings → Text-to-speech (Google Speech Services → Install voice data).</Text>
        ) : null}
      </Card>
      <Card title="When are alerts spoken?">
        <Text style={ui.help}>
          Only for alerts this account receives as notifications. Overspeed needs a speed limit on the vehicle (or the geofence), geofence alerts need a geofence. Keep the media volume up.
        </Text>
      </Card>
      <Button title={saving ? 'Saving…' : 'Save'} onPress={save} disabled={saving} />
      {message ? <Text style={[ui.help, { marginTop: 8, textAlign: 'center' }]}>{message}</Text> : null}
    </ScrollView>
  );
}
