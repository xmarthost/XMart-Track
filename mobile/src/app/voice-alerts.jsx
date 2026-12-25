import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, Chips, SwitchRow, ui, useContentStyle } from '../components/ui';
import { isAdmin } from '../state/role';
import { VOICE_TYPES, phoneVoice, phoneVoices, speakSample, speakWithVoice, spoken } from '../state/voiceText';

const TYPES_KEY = 'xm.voice';
const LANG_LABEL = { ur: 'Urdu', hi: 'Hindi', en: 'English' };
const listOf = (value) => String(value || '').split(/[,\s]+/).filter((t) => t && t !== 'none');

// Voice alerts: the phone speaks important alerts (also when the app is closed).
// The administrator sets everything for all accounts here: which alerts, language, the voice, on / off for
// everyone, and can try each line with a real vehicle's number. A customer only switches it on or off.
export default function VoiceAlerts() {
  const { user, setUser, devices, fleet } = useApp();
  const contentStyle = useContentStyle();
  const admin = isAdmin(user);
  const own = user?.attributes?.[TYPES_KEY];

  const [server, setServer] = useState(null);
  const [defaults, setDefaults] = useState([]);
  const [allOff, setAllOff] = useState(false);
  const [language, setLanguage] = useState('ur');
  const [voices, setVoices] = useState([]);
  const [chosen, setChosen] = useState('');
  const [phone, setPhone] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // the vehicle whose number the test lines say (administrator)
  const [query, setQuery] = useState('');
  const [vehicle, setVehicle] = useState(null);

  useEffect(() => {
    api('api/server')
      .then((data) => {
        setServer(data);
        const a = data.attributes || {};
        setDefaults(listOf(a['xm.voice.default']));
        setAllOff(Boolean(a['xm.voice.off']));
        setLanguage(a['xm.voice.language'] === 'en' ? 'en' : 'ur');
        setChosen(a['xm.voice.name'] || '');
      })
      .catch(() => setServer(null));
    phoneVoices().then(setVoices);
  }, []);
  useEffect(() => {
    phoneVoice(language).then(setPhone);
  }, [language]);

  const vehicles = useMemo(() => {
    const all = { ...(fleet?.devices || {}), ...(devices || {}) };
    return Object.values(all).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [devices, fleet]);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/[\s-]/g, '');
    if (!q) return [];
    return vehicles.filter((d) => `${d.name} ${d.uniqueId}`.toLowerCase().replace(/[\s-]/g, '').includes(q)).slice(0, 8);
  }, [query, vehicles]);

  const shown = voices.filter((v) => (language === 'en' ? v.lang === 'en' : v.lang !== 'en'));
  const chosenVoice = voices.find((v) => v.id === chosen);
  const name = vehicle?.name;
  const test = (type) => (chosenVoice ? speakWithVoice(type, chosenVoice, name) : speakSample(type, language, name));

  // customer: on = follow the administrator's alerts, off = "none"
  const customerOn = own === undefined ? true : own !== 'none' && listOf(own).length > 0;
  const setCustomer = async (on) => {
    setBusy(true);
    setMessage('');
    try {
      const attributes = { ...user.attributes };
      if (on) delete attributes[TYPES_KEY];
      else attributes[TYPES_KEY] = 'none';
      setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
      setMessage(on ? 'Voice alerts are on.' : 'Voice alerts are off for your account.');
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setBusy(false);
    }
  };

  const saveForAll = async (pushToEveryone) => {
    setBusy(true);
    setMessage('');
    try {
      const attributes = { ...(server.attributes || {}) };
      const put = (key, value) => {
        if (value) attributes[key] = value;
        else delete attributes[key];
      };
      put('xm.voice.default', defaults.join(','));
      put('xm.voice.off', allOff || undefined);
      put('xm.voice.language', language);
      put('xm.voice.name', chosenVoice?.id);
      setServer(await apiJson('api/server', 'PUT', { ...server, attributes }));
      // the administrator's own account follows the same settings
      if (own !== undefined) {
        const mine = { ...user.attributes };
        delete mine[TYPES_KEY];
        delete mine['xm.voiceLanguage'];
        delete mine['xm.voiceName'];
        setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes: mine }));
      }
      if (pushToEveryone) {
        const result = await apiJson('api/xmart/dealer/voice-reset', 'POST', {});
        setMessage(`Saved and pushed to every account (${result?.changed ?? 0} own choices replaced).`);
      } else {
        setMessage('Saved for all accounts. Customers who switched voice alerts off keep them off.');
      }
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setBusy(false);
    }
  };

  if (!admin) {
    return (
      <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]}>
        <Card
          title="Voice alerts"
          subtitle="The phone speaks important alerts out loud (overspeed, geofence, engine, alarms), also when XMart Track is closed."
        >
          {server && allOff ? (
            <Text style={ui.help}>Voice alerts are switched off for all accounts at the moment.</Text>
          ) : (
            <>
              <SwitchRow label="Speak alerts on my phone" value={customerOn} onValueChange={setCustomer} disabled={busy} />
              <Pressable onPress={() => speakSample('overspeed', language)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
                <MaterialIcons name="volume-up" size={24} color={colors.teal} />
                <Text style={{ marginLeft: 8, color: colors.teal, fontWeight: '700' }}>Hear an example</Text>
              </Pressable>
            </>
          )}
          {message ? <Text style={[ui.help, { marginTop: 6 }]}>{message}</Text> : null}
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]} keyboardShouldPersistTaps="handled">
      <Card title="Try with a vehicle" subtitle="Choose a vehicle, then tap a speaker below to hear exactly how its number is spoken.">
        <View style={[ui.input, { flexDirection: 'row', alignItems: 'center' }]}>
          <MaterialIcons name="search" size={20} color={colors.muted} />
          <TextInput
            style={{ flex: 1, marginLeft: 6, color: colors.text }}
            placeholder={vehicle ? vehicle.name : 'Vehicle name or number'}
            placeholderTextColor="#94A3B8"
            value={query}
            onChangeText={setQuery}
            autoCapitalize="characters"
          />
        </View>
        {found.map((d) => (
          <Pressable
            key={d.id}
            onPress={() => {
              setVehicle(d);
              setQuery('');
            }}
            style={{ paddingVertical: 8, flexDirection: 'row', alignItems: 'center' }}
          >
            <MaterialIcons name="directions-car" size={20} color={colors.teal} />
            <Text style={{ marginLeft: 8, color: colors.text, fontWeight: '600' }}>{d.name}</Text>
          </Pressable>
        ))}
        <Text style={[ui.help, { marginTop: 6 }]}>
          {`Spoken as: ${spoken(vehicle?.name || 'LEA-4521', phone === 'hi' ? 'hi' : phone === 'en' ? 'en' : 'ur')}`}
        </Text>
      </Card>

      <Card title="For all accounts" subtitle="Every customer hears these alerts. A customer can only switch them off for their own account.">
        <SwitchRow label="Voice alerts on for everyone" value={!allOff} onValueChange={(on) => setAllOff(!on)} />
        {VOICE_TYPES.map((type) => (
          <View key={type.key} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <SwitchRow
                label={type.label}
                value={defaults.includes(type.key)}
                onValueChange={(on) => setDefaults(on ? [...new Set([...defaults, type.key])] : defaults.filter((t) => t !== type.key))}
              />
            </View>
            <Pressable onPress={() => test(type.key)} style={{ padding: 8, marginLeft: 4 }} accessibilityLabel={`Test ${type.label}`}>
              <MaterialIcons name="volume-up" size={24} color={colors.teal} />
            </Pressable>
          </View>
        ))}
      </Card>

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
      </Card>

      <Card
        title="Voice"
        subtitle="Tap a voice to hear it. Phones that have the same voice use it; others use their own Urdu or Hindi voice. More voices: Settings → Text-to-speech → Google → Install voice data → Urdu."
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
              speakWithVoice('overspeed', v, name);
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

      <View style={{ gap: 8 }}>
        <Button title={busy ? 'Saving…' : 'Save for all accounts'} onPress={() => saveForAll(false)} disabled={busy || !server} />
        <Button title="Push to everyone now (also those who switched off)" onPress={() => saveForAll(true)} disabled={busy || !server} />
      </View>
      {message ? <Text style={[ui.help, { marginTop: 8, textAlign: 'center' }]}>{message}</Text> : null}
      <Text style={[ui.help, { marginTop: 8 }]}>
        Alerts are spoken only for notifications an account receives. Overspeed needs a speed limit, geofence alerts a geofence.
      </Text>
    </ScrollView>
  );
}
