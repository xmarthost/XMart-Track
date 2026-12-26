import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { createAudioPlayer } from 'expo-audio';
import { api, apiJson, getBase } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, Chips, Field, SwitchRow, ui, useContentStyle } from '../components/ui';
import { isAdmin } from '../state/role';
import { ALL_TYPES, VOICE_TYPES, phoneVoice, phoneVoices, speakSample, speakWithVoice, spoken } from '../state/voiceText';

const TYPES_KEY = 'xm.voice';
const LANG_LABEL = { ur: 'Urdu', hi: 'Hindi', en: 'English' };
const PROVIDERS = [
  { value: 'off', label: 'Off (phone voice)' },
  { value: 'elevenlabs', label: 'ElevenLabs AI' },
  { value: 'uplift', label: 'Uplift AI (Pakistan)' },
  { value: 'google', label: 'Google' },
  { value: 'azure', label: 'Microsoft' },
];
const WHERE = {
  elevenlabs: 'elevenlabs.io → Developers → API keys. Shows the Urdu voices of the ElevenLabs voice library (AI, very natural).',
  uplift: 'upliftai.org → API keys (sk_api_…). Pakistani AI Urdu voices made for Urdu.',
  google: 'Google Cloud Console → enable Text-to-Speech API → Credentials → API key.',
  azure: 'Azure portal → create a Speech resource → Keys and Endpoint (key and region).',
};
const GENDER = { female: 'Female', male: 'Male' };
// a readable name: "ur-PK-UzmaNeural" → "Uzma (Pakistan)", "ur-IN-Chirp3-HD-Charon" → "Charon HD (India)"
const voiceLabel = (name, label) => {
  if (label) return label;
  const parts = String(name).split('-');
  const country = parts[1] === 'PK' ? 'Pakistan' : parts[1] === 'IN' ? 'India' : parts[1];
  const rest = parts.slice(2).join(' ').replace(/Neural$/, '').replace(/^Chirp3 HD (.*)$/, '$1 HD');
  return `${rest} (${country})`;
};
let preview = null;
const playUrl = (url) => {
  try {
    preview?.remove();
  } catch {
    // already gone
  }
  preview = createAudioPlayer({ uri: url });
  preview.play();
};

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
  // online Urdu voices (Google / Microsoft): key stays on the server
  const [cloud, setCloud] = useState({ provider: 'off', region: '', voice: '', hasKey: false });
  const [cloudKey, setCloudKey] = useState('');
  const [cloudVoices, setCloudVoices] = useState([]);
  const [cloudMessage, setCloudMessage] = useState('');
  const [speedAll, setSpeedAll] = useState('');
  const [generalMessage, setGeneralMessage] = useState('');

  useEffect(() => {
    api('api/server')
      .then((data) => {
        setServer(data);
        const a = data.attributes || {};
        setDefaults(a['xm.voice.default'] === undefined ? ALL_TYPES : listOf(a['xm.voice.default']));
        setSpeedAll(a.speedLimit ? String(Math.round(a.speedLimit * 1.852)) : '');
        setAllOff(Boolean(a['xm.voice.off']));
        setLanguage(a['xm.voice.language'] === 'en' ? 'en' : 'ur');
        setChosen(a['xm.voice.name'] || '');
      })
      .catch(() => setServer(null));
    phoneVoices().then(setVoices);
    if (admin) {
      api('api/xmart/voice/cloud')
        .then((data) => {
          setCloud(data);
          if (data.hasKey && data.provider !== 'off') {
            api('api/xmart/voice/cloud/voices').then((list) => Array.isArray(list) && setCloudVoices(list)).catch(() => {});
          }
        })
        .catch(() => {});
    }
  }, [admin]);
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

  // Urdu voices only (no Hindi voices in the list)
  const shown = voices.filter((v) => (language === 'en' ? v.lang === 'en' : v.lang === 'ur'));
  const chosenVoice = voices.find((v) => v.id === chosen);
  const name = vehicle?.name;
  const test = (type) => {
    if (cloudOn && language === 'ur') hearCloud(cloud.voice, type);
    else if (chosenVoice) speakWithVoice(type, chosenVoice, name);
    else speakSample(type, language, name);
  };

  // customer: each alert type on / off. No own choice = the administrator's choice (all on by default).
  const mine = own === undefined ? defaults : own === 'none' ? [] : listOf(own);
  const setCustomerType = async (key, on) => {
    const next = on ? [...new Set([...mine, key])] : mine.filter((t) => t !== key);
    setBusy(true);
    setMessage('');
    try {
      const attributes = { ...user.attributes, [TYPES_KEY]: next.length ? next.join(',') : 'none' };
      setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setBusy(false);
    }
  };

  // administrator: speed limit for every vehicle and public sign-up in the app (server settings)
  const saveGeneral = async (changes, done) => {
    setGeneralMessage('');
    try {
      setServer(await apiJson('api/server', 'PUT', { ...server, ...changes }));
      setGeneralMessage(done);
    } catch (error) {
      setGeneralMessage(`Not saved: ${error?.message || 'try again'}`);
    }
  };
  const saveSpeedAll = () => {
    const kmh = Number(speedAll || 0);
    const attributes = { ...(server.attributes || {}) };
    if (kmh > 0) attributes.speedLimit = Math.round((kmh / 1.852) * 100) / 100;
    else delete attributes.speedLimit;
    saveGeneral({ attributes }, kmh > 0 ? `Speed limit ${kmh} km/h saved for all vehicles.` : 'Speed limit for all vehicles removed.');
  };

  const saveCloud = async (changes) => {
    const next = { ...cloud, ...changes };
    setCloudMessage('');
    try {
      await apiJson('api/xmart/voice/cloud', 'PUT', {
        provider: next.provider,
        key: cloudKey.trim(),
        region: next.region || '',
        voice: next.voice || '',
      });
      const saved = await api('api/xmart/voice/cloud');
      setCloud(saved);
      setCloudKey('');
      if (saved.hasKey && saved.provider !== 'off') {
        const list = await api('api/xmart/voice/cloud/voices');
        if (Array.isArray(list)) {
          setCloudVoices(list);
          setCloudMessage(list.length ? `${list.length} Urdu voices found. Tap one to hear it.` : 'No Urdu voice found for this key.');
        }
      } else {
        setCloudVoices([]);
        setCloudMessage(saved.provider === 'off' ? 'Online voices off: phones use their own voice.' : 'Saved. Enter the API key.');
      }
    } catch (error) {
      setCloudMessage(`Not saved: ${error?.message || 'try again'}`);
    }
  };

  const hearCloud = async (voiceName, type = 'overspeed') => {
    setCloudMessage('Making the sound…');
    try {
      const result = await apiJson('api/xmart/voice/cloud/preview', 'POST', { vehicle: name || '', type, voice: voiceName });
      if (!result?.ok) {
        setCloudMessage(result?.error || 'No sound');
        return;
      }
      setCloudMessage('');
      playUrl(`${getBase()}/${result.url}`);
    } catch (error) {
      setCloudMessage(`No sound: ${error?.message || 'try again'}`);
    }
  };
  const cloudOn = cloud.provider !== 'off' && cloud.hasKey && cloud.voice;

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
            VOICE_TYPES.map((type) => (
              <View key={type.key} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <SwitchRow label={type.label} value={mine.includes(type.key)} onValueChange={(on) => setCustomerType(type.key, on)} disabled={busy} />
                </View>
                <Pressable onPress={() => speakSample(type.key, language)} style={{ padding: 8, marginLeft: 4 }} accessibilityLabel={`Hear ${type.label}`}>
                  <MaterialIcons name="volume-up" size={24} color={colors.teal} />
                </Pressable>
              </View>
            ))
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

      <Card title="For all vehicles and accounts">
        <Field
          label="Speed limit for all vehicles (km/h)"
          value={speedAll}
          onChangeText={(v) => setSpeedAll(v.replace(/[^\d]/g, ''))}
          keyboardType="number-pad"
          placeholder="e.g. 80 (empty = no limit)"
          help="Overspeed alert and voice for every vehicle. A vehicle's own limit (vehicle settings) comes first."
        />
        <View style={{ marginTop: 8 }}>
          <Button title="Save speed limit" onPress={saveSpeedAll} disabled={!server} />
        </View>
        <SwitchRow
          label="Anyone can create an account in the app (Register)"
          value={Boolean(server?.registration)}
          onValueChange={(on) => saveGeneral({ registration: on }, on ? 'Register is shown on the app login screen.' : 'Register is hidden: only you and your dealers create accounts.')}
          disabled={!server}
        />
        {generalMessage ? <Text style={[ui.help, { marginTop: 6 }]}>{generalMessage}</Text> : null}
      </Card>

      <Card
        title="Online Urdu voices (best quality)"
        subtitle="AI Urdu voices, male and female, that sound like a real announcer. The server makes the sound once and every phone plays the same voice. Needs an API key of the service (paid by use; most have a free monthly amount)."
      >
        <Chips options={PROVIDERS} value={cloud.provider} onChange={(value) => setCloud({ ...cloud, provider: value, voice: '' })} />
        {cloud.provider !== 'off' ? (
          <>
            <Text style={[ui.help, { marginTop: 8 }]}>{`Key: ${WHERE[cloud.provider] || ''}`}</Text>
            <TextInput
              style={[ui.input, { marginTop: 10 }]}
              placeholder={cloud.hasKey ? 'API key saved (type a new one to change it)' : 'API key'}
              placeholderTextColor="#94A3B8"
              value={cloudKey}
              onChangeText={setCloudKey}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
            {cloud.provider === 'azure' ? (
              <TextInput
                style={[ui.input, { marginTop: 8 }]}
                placeholder="Region of the Speech resource, e.g. centralindia or eastus"
                placeholderTextColor="#94A3B8"
                value={cloud.region}
                onChangeText={(region) => setCloud({ ...cloud, region })}
                autoCapitalize="none"
                autoCorrect={false}
              />
            ) : null}
            <View style={{ marginTop: 8 }}>
              <Button title="Save and load the Urdu voices" onPress={() => saveCloud({})} />
            </View>
          </>
        ) : (
          <View style={{ marginTop: 8 }}>
            <Button title="Save (use the phone's own voice)" onPress={() => saveCloud({ provider: 'off' })} />
          </View>
        )}
        {cloud.provider !== 'off'
          ? cloudVoices.map((v) => (
              <Pressable
                key={v.name}
                onPress={() => {
                  setCloud({ ...cloud, voice: v.name });
                  hearCloud(v.name);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}
              >
                <MaterialIcons name={cloud.voice === v.name ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={colors.teal} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{voiceLabel(v.name, v.label)}</Text>
                  <Text style={ui.help}>{GENDER[v.gender] || v.gender || 'Urdu'}</Text>
                </View>
                <MaterialIcons name="play-circle-outline" size={26} color={colors.teal} />
              </Pressable>
            ))
          : null}
        {cloud.provider !== 'off' && cloudVoices.length ? (
          <View style={{ marginTop: 8 }}>
            <Button title="Use this voice for everyone" onPress={() => saveCloud({})} disabled={!cloud.voice} />
          </View>
        ) : null}
        {cloudMessage ? <Text style={[ui.help, { marginTop: 6 }]}>{cloudMessage}</Text> : null}
        {cloudOn ? <Text style={[ui.help, { marginTop: 6 }]}>{`In use: ${voiceLabel(cloud.voice, cloudVoices.find((v) => v.name === cloud.voice)?.label)}. Phones without internet at that moment use their own voice.`}</Text> : null}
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
        title={cloudOn ? 'Phone voice (when the online voice is not available)' : 'Phone voice'}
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
