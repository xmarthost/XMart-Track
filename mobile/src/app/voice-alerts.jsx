import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, Chips, SwitchRow, ui, useContentStyle } from '../components/ui';
import { isAdmin } from '../state/role';
import { VOICE_TYPES, phoneVoice, phoneVoices, speakSample, speakWithVoice } from '../state/voiceText';

const TYPES_KEY = 'xm.voice';
const LANGUAGE_KEY = 'xm.voiceLanguage';
const VOICE_KEY = 'xm.voiceName';
const LANG_LABEL = { ur: 'Urdu', hi: 'Hindi', en: 'English' };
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
  const own = user?.attributes?.[TYPES_KEY];
  const listOf = (value) => String(value || '').split(/[,\s]+/).filter((t) => t && t !== 'none');
  const [types, setTypes] = useState(listOf(own));
  const [server, setServer] = useState(null); // the administrator's settings for every account
  const [defaults, setDefaults] = useState([]);
  const [allOff, setAllOff] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');
  const admin = isAdmin(user);
  useEffect(() => {
    api('api/server')
      .then((data) => {
        setServer(data);
        const list = listOf(data.attributes?.['xm.voice.default']);
        setDefaults(list);
        setAllOff(Boolean(data.attributes?.['xm.voice.off']));
        // no own choice yet: the account follows the administrator's default
        if (own === undefined) setTypes(list);
      })
      .catch(() => setServer(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const saveForAll = async (pushToEveryone) => {
    setAdminMessage('');
    try {
      const attributes = { ...(server.attributes || {}) };
      if (defaults.length) attributes['xm.voice.default'] = defaults.join(',');
      else delete attributes['xm.voice.default'];
      if (allOff) attributes['xm.voice.off'] = true;
      else delete attributes['xm.voice.off'];
      const updated = await apiJson('api/server', 'PUT', { ...server, attributes });
      setServer(updated);
      if (pushToEveryone) {
        const result = await apiJson('api/xmart/dealer/voice-reset', 'POST', {});
        setAdminMessage(`Saved. Every account now uses these alerts (${result?.changed ?? 0} own choices replaced).`);
      } else {
        setAdminMessage('Saved. Accounts that did not choose their own alerts use these.');
      }
    } catch (error) {
      setAdminMessage(`Not saved: ${error?.message || 'try again'}`);
    }
  };
  const [language, setLanguage] = useState(user?.attributes?.[LANGUAGE_KEY] === 'en' ? 'en' : 'ur');
  const [voice, setVoice] = useState(null);
  const [voices, setVoices] = useState([]);
  const [chosen, setChosen] = useState(user?.attributes?.[VOICE_KEY] || '');
  useEffect(() => {
    phoneVoices().then(setVoices);
  }, []);
  const shown = voices.filter((v) => (language === 'en' ? v.lang === 'en' : v.lang !== 'en'));
  const chosenVoice = voices.find((v) => v.id === chosen);
  const test = (type) => (chosenVoice ? speakWithVoice(type, chosenVoice) : speakSample(type, language));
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
      if (chosenVoice) attributes[VOICE_KEY] = chosenVoice.id;
      else delete attributes[VOICE_KEY];
      // all switched off is kept as "none" (else the account would follow the administrator's default)
      attributes[TYPES_KEY] = types.length ? types.join(',') : 'none';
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
            <Pressable onPress={() => test(type.key)} style={{ padding: 8, marginLeft: 4 }} accessibilityLabel={`Test ${type.label}`}>
              <MaterialIcons name="volume-up" size={24} color={colors.teal} />
            </Pressable>
          </View>
        ))}
        <Text style={[ui.help, { marginTop: 8 }]}>Tap the speaker to hear the line now (test). The real alert says your vehicle's name, speed and geofence.</Text>
      </Card>
      {allOff && !admin ? (
        <Card title="Switched off">
          <Text style={ui.help}>Voice alerts are switched off for all accounts by the administrator.</Text>
        </Card>
      ) : null}
      <Card title="Language">
        <Chips
          options={[
            { value: 'ur', label: 'Urdu' },
            { value: 'en', label: 'English' },
          ]}
          value={language}
          onChange={(value) => {
            setLanguage(value);
            setChosen('');
          }}
        />
        {voice ? <Text style={[ui.help, { marginTop: 8 }]}>{`This phone: ${VOICE_NAMES[voice]}.`}</Text> : null}
        {language === 'ur' && voice === 'en' ? (
          <Text style={[ui.help, { marginTop: 4 }]}>No Urdu or Hindi voice on this phone: install one in Settings → Text-to-speech (Google Speech Services → Install voice data).</Text>
        ) : null}
      </Card>
      <Card
        title="Choose the voice"
        subtitle="Tap a voice to hear it and choose it. Alerts are then spoken in this voice. More voices: Settings → Text-to-speech → Google → Install voice data → Urdu."
      >
        <Pressable onPress={() => setChosen('')} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
          <MaterialIcons name={!chosenVoice ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={colors.teal} />
          <Text style={{ marginLeft: 10, color: colors.text, fontWeight: '600' }}>Phone default</Text>
        </Pressable>
        {shown.map((v, index) => (
          <Pressable
            key={v.id}
            onPress={() => {
              setChosen(v.id);
              speakWithVoice('overspeed', v);
            }}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}
          >
            <MaterialIcons name={chosen === v.id ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={colors.teal} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{`${LANG_LABEL[v.lang]} voice ${index + 1}`}</Text>
              <Text style={ui.help} numberOfLines={1}>{`${v.language} • ${/network/i.test(v.id) ? 'needs internet' : 'works offline'}`}</Text>
            </View>
            <MaterialIcons name="play-circle-outline" size={26} color={colors.teal} />
          </Pressable>
        ))}
        {!shown.length ? <Text style={ui.help}>No voice for this language found on this phone.</Text> : null}
      </Card>
      <Card title="When are alerts spoken?">
        <Text style={ui.help}>
          Only for alerts this account receives as notifications. Overspeed needs a speed limit on the vehicle (or the geofence), geofence alerts need a geofence. Keep the media volume up.
        </Text>
      </Card>
      <Button title={saving ? 'Saving…' : 'Save'} onPress={save} disabled={saving} />
      {admin && server ? (
        <Card
          title="For all accounts (administrator)"
          subtitle="The alerts every customer hears unless they choose their own. A customer can still switch them off on this screen."
        >
          <SwitchRow label="Voice alerts on for everyone" value={!allOff} onValueChange={(on) => setAllOff(!on)} />
          {!allOff &&
            VOICE_TYPES.map((type) => (
              <SwitchRow
                key={type.key}
                label={type.label}
                value={defaults.includes(type.key)}
                onValueChange={(on) => setDefaults(on ? [...new Set([...defaults, type.key])] : defaults.filter((t) => t !== type.key))}
              />
            ))}
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button title="Save for all accounts" onPress={() => saveForAll(false)} />
            <Button title="Push to everyone now (replaces their own choice)" onPress={() => saveForAll(true)} />
          </View>
          {adminMessage ? <Text style={[ui.help, { marginTop: 8 }]}>{adminMessage}</Text> : null}
        </Card>
      ) : null}
      {message ? <Text style={[ui.help, { marginTop: 8, textAlign: 'center' }]}>{message}</Text> : null}
    </ScrollView>
  );
}
