import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { createAudioPlayer } from 'expo-audio';
import { api, apiJson, getBase } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, Chips, SwitchRow, ui, useContentStyle } from '../components/ui';
import { isAdmin } from '../state/role';
import VoiceCars from '../components/VoiceCars';
import { ROAD_GROUPS, ROAD_KEYS as ROAD_KEY_LIST, roadApi } from '../api/road';
import { loaders, peek, put as keepPreloaded, refresh } from '../state/preload';
import { ALL_TYPES, VOICE_TYPES, phoneVoices, speakSample, speakText, speakWithVoice } from '../state/voiceText';

const TYPES_KEY = 'xm.voice';
const CAMERA_MODES = [
  { value: 'smart', label: 'Smart' },
  { value: 'every', label: 'Every camera' },
  { value: 'off', label: 'Off' },
];
const ROAD_KEYS = new Set(ROAD_KEY_LIST);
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

const Row = ({ label, value, onChange, speaker, disabled, onTest, note }) => (
  <View>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1 }}>
        <SwitchRow label={label} value={value} onValueChange={onChange} disabled={disabled} />
      </View>
      {speaker ? (
        <Pressable onPress={() => onTest(speaker)} hitSlop={6} style={{ padding: 6, marginLeft: 2 }} accessibilityLabel={`Hear ${label}`}>
          <MaterialIcons name="volume-up" size={20} color={colors.teal} />
        </Pressable>
      ) : null}
    </View>
    {speaker && note?.key === speaker && note.text ? <Text style={[ui.help, { marginBottom: 4 }]}>{note.text}</Text> : null}
  </View>
);
const Heading = ({ title }) => <Text style={[ui.label, { marginTop: 12, marginBottom: 2, color: colors.muted }]}>{title}</Text>;

// Voice alerts: the phone speaks important alerts (also when the app is closed), Urdu only.
// Customer: My vehicles + one list of switches (vehicle alerts and road alerts). Nothing else.
// Administrator: the same list for all accounts with a speaker per alert (plays the AI voice), the voices,
// the road options and the road data.
// Alert length: short = only what happened ("Ignition on", "Camera ahead"); normal = the full sentence (default)
const STYLES = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Normal (full sentence)' },
];
const STYLE_EXAMPLE = {
  short: 'Example: "Ignition on." / "Camera ahead." / "Over speed, 85, limit 60."',
  medium: 'Example: "Notice: vehicle L E A 4 5 2 1, the engine has been started."',
};

export default function VoiceAlerts() {
  const { user, setUser, devices } = useApp();
  const contentStyle = useContentStyle();
  const admin = isAdmin(user);
  const own = user?.attributes?.[TYPES_KEY];

  // everything this screen shows first was loaded after sign-in (state/preload.js): the switches open in
  // their real position at once and the fresh answers replace them quietly
  const serverState = (data) => {
    const a = data?.attributes || {};
    return {
      defaults: a['xm.voice.default'] === undefined ? ALL_TYPES : listOf(a['xm.voice.default']),
      allOff: Boolean(a['xm.voice.off']),
      roadServer: { camera: a['xm.road.camera'] || 'smart', first: Number(a['xm.road.first'] || 3), lead: Number(a['xm.road.lead'] || 45) },
      chosen: a['xm.voice.name'] || '',
      style: a['xm.voice.style'] === 'short' ? 'short' : 'medium',
    };
  };
  const first = serverState(peek('server'));
  const roadOffFrom = () => new Set((admin ? peek('roadSettings')?.serverOff : null) || peek('roadFeatures')?.off || []);

  const [server, setServer] = useState(() => peek('server') || null);
  const [defaults, setDefaults] = useState(first.defaults);
  const [allOff, setAllOff] = useState(first.allOff);
  const language = 'ur';
  const [voices, setVoices] = useState(() => peek('phoneVoices') || []);
  const [chosen, setChosen] = useState(first.chosen);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // online Urdu voices (Google / Microsoft): key stays on the server
  const [cloud, setCloud] = useState(() => (admin && peek('voiceCloud')) || { provider: 'off', region: '', voice: '', hasKey: false });
  const [cloudKey, setCloudKey] = useState('');
  const [cloudVoices, setCloudVoices] = useState(() => (admin && peek('cloudVoices')) || []);
  const [cloudMessage, setCloudMessage] = useState('');
  const [pickCloud, setPickCloud] = useState(false);
  const [pickPhone, setPickPhone] = useState(false);
  // road alerts: switched off for everyone (administrator, road settings file) and the server road options
  const [roadOffAll, setRoadOffAll] = useState(roadOffFrom);
  const [roadSettings, setRoadSettings] = useState(() => (admin && peek('roadSettings')) || null);
  const [roadServer, setRoadServer] = useState(first.roadServer);
  const [testNote, setTestNote] = useState({ key: '', text: '' });
  // alert length for all accounts (administrator) and this account's own choice
  const [style, setStyle] = useState(first.style);

  useEffect(() => {
    refresh('server', loaders.server)
      .then((data) => {
        setServer(data);
        const s = serverState(data);
        setDefaults(s.defaults);
        setAllOff(s.allOff);
        setRoadServer(s.roadServer);
        setChosen(s.chosen);
        setStyle(s.style);
      })
      .catch(() => setServer((now) => now || null));
    refresh('phoneVoices', loaders.phoneVoices).then(setVoices).catch(() => {});
    refresh('roadFeatures', loaders.roadFeatures)
      .then((data) => !admin && setRoadOffAll(new Set(data?.off || [])))
      .catch(() => {});
    if (admin) {
      refresh('roadSettings', loaders.roadSettings)
        .then((data) => {
          setRoadSettings(data);
          setRoadOffAll(new Set(data?.serverOff || []));
        })
        .catch(() => {});
      refresh('voiceCloud', loaders.voiceCloud)
        .then((data) => {
          setCloud(data);
          if (data.hasKey && data.provider !== 'off') {
            refresh('cloudVoices', loaders.cloudVoices).then((list) => Array.isArray(list) && setCloudVoices(list)).catch(() => {});
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin]);


  // Urdu voices only (no Hindi voices in the list)
  const shown = voices.filter((v) => v.lang === 'ur');
  const chosenVoice = voices.find((v) => v.id === chosen);
  // sample vehicle number in the test lines
  const name = 'LEA-4521';
  const phoneSpeak = (type) => {
    if (chosenVoice) speakWithVoice(type, chosenVoice, name);
    else speakSample(type, language, name);
  };
  // the speaker of one alert row: the selected AI voice from the server; the phone voice only when there is none
  const test = async (type) => {
    const road = ROAD_KEYS.has(type);
    if (!cloudOn && !road && style !== 'short') {
      phoneSpeak(type);
      return;
    }
    setTestNote({ key: type, text: cloudOn ? 'Making the sound…' : '' });
    try {
      const result = await apiJson('api/xmart/voice/cloud/preview', 'POST', { vehicle: name || '', type, voice: cloudOn ? cloud.voice : '', style });
      if (result?.ok) {
        playUrl(`${getBase()}/${result.url}`);
        setTestNote({ key: '', text: '' });
        return;
      }
      if (road || style === 'short') speakText(result?.text, chosenVoice);
      else phoneSpeak(type);
      setTestNote({ key: type, text: cloudOn ? `Phone voice used. ${result?.error || ''}`.trim() : '' });
    } catch (error) {
      if (!road) phoneSpeak(type);
      setTestNote({ key: type, text: `No sound from the server: ${error?.message || 'try again'}` });
    }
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

  // this account's alert length (user attribute xm.voiceStyle); none = the administrator's choice
  const ownStyle = user?.attributes?.['xm.voiceStyle'];
  const myStyle = ownStyle === 'short' || ownStyle === 'medium' ? ownStyle : style;
  const setMyStyle = async (value) => {
    setBusy(true);
    setMessage('');
    try {
      const attributes = { ...user.attributes, 'xm.voiceStyle': value };
      setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setBusy(false);
    }
  };

  // customer: road alerts off for this account (user attribute xm.road.off); alerts off by default (optIn,
  // e.g. vehicle moving at night) are on only when listed in xm.road.on
  const roadOff = new Set(listOf(user?.attributes?.['xm.road.off']));
  const roadOn = new Set(listOf(user?.attributes?.['xm.road.on']));
  const roadIsOn = (item) => (item.optIn ? roadOn.has(item.key) : !roadOff.has(item.key));
  const setRoadFeature = async (key, on, optIn) => {
    const name = optIn ? 'xm.road.on' : 'xm.road.off';
    const next = new Set(optIn ? roadOn : roadOff);
    if (on === !!optIn) next.add(key);
    else next.delete(key);
    setBusy(true);
    setMessage('');
    try {
      const attributes = { ...user.attributes };
      if (next.size) attributes[name] = [...next].join(',');
      else delete attributes[name];
      setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
    } catch (error) {
      setMessage(`Not saved: ${error?.message || 'try again'}`);
    } finally {
      setBusy(false);
    }
  };

  // a typed key is ADDED to the saved keys (several accounts: when one has no credit left the next is used)
  const saveCloud = async (changes, removeKeys = []) => {
    const next = { ...cloud, ...changes };
    setCloudMessage('');
    try {
      await apiJson('api/xmart/voice/cloud', 'PUT', {
        provider: next.provider,
        key: cloudKey.trim(),
        region: next.region || '',
        voice: next.voice || '',
        removeKeys,
      });
      const saved = await api('api/xmart/voice/cloud');
      setCloud(saved);
      keepPreloaded('voiceCloud', saved);
      setCloudKey('');
      if (saved.hasKey && saved.provider !== 'off') {
        const list = await api('api/xmart/voice/cloud/voices');
        if (Array.isArray(list)) {
          setCloudVoices(list);
          keepPreloaded('cloudVoices', list);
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

  const [confirmClear, setConfirmClear] = useState(false);
  // every saved AI sound is deleted; each is made again (with credit) the next time it is spoken
  const clearSaved = async () => {
    setConfirmClear(false);
    try {
      const result = await apiJson('api/xmart/voice/cloud/saved', 'DELETE');
      setCloud(await api('api/xmart/voice/cloud'));
      setCloudMessage(`${result?.deleted ?? 0} saved sounds deleted. They are made again when needed.`);
    } catch (error) {
      setCloudMessage(`Not deleted: ${error?.message || 'try again'}`);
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
  const keys = Array.isArray(cloud.keys) ? cloud.keys : [];
  const paused = keys.filter((k) => k.paused).length;

  // tapping a voice saves it at once: before, it was kept only after "Use this voice for everyone" at the end of
  // the long list, and "Save for all accounts" left the server without a voice (= phones used their own voice)
  const chooseCloudVoice = async (v) => {
    setCloud((now) => ({ ...now, voice: v.name }));
    try {
      await apiJson('api/xmart/voice/cloud', 'PUT', {
        provider: cloud.provider,
        key: '',
        region: cloud.region || '',
        voice: v.name,
        removeKeys: [],
      });
      const saved = await api('api/xmart/voice/cloud');
      setCloud(saved);
      keepPreloaded('voiceCloud', saved);
      setCloudMessage(`Saved: ${voiceLabel(v.name, v.label)} now speaks every alert.`);
      setPickCloud(false); // the card shows the chosen voice with a Change button
    } catch (error) {
      setCloudMessage(`Voice not saved: ${error?.message || 'try again'}`);
    }
  };

  const saveForAll = async (pushToEveryone) => {
    setBusy(true);
    setMessage('');
    try {
      // a voice tapped in the list but not yet saved: saved together with the rest
      const savedCloud = peek('voiceCloud');
      if (admin && cloud.provider !== 'off' && cloud.voice && savedCloud && savedCloud.voice !== cloud.voice) {
        await apiJson('api/xmart/voice/cloud', 'PUT', { provider: cloud.provider, key: '', region: cloud.region || '', voice: cloud.voice, removeKeys: [] });
        const fresh = await api('api/xmart/voice/cloud');
        setCloud(fresh);
        keepPreloaded('voiceCloud', fresh);
      }
      const attributes = { ...(server.attributes || {}) };
      const put = (key, value) => {
        if (value) attributes[key] = value;
        else delete attributes[key];
      };
      put('xm.voice.default', defaults.join(','));
      put('xm.voice.off', allOff || undefined);
      put('xm.voice.language', 'ur');
      put('xm.voice.name', chosenVoice?.id);
      put('xm.voice.style', style === 'short' ? 'short' : undefined);
      put('xm.road.camera', roadServer.camera === 'smart' ? undefined : roadServer.camera);
      put('xm.road.first', roadServer.first === 3 ? undefined : String(roadServer.first));
      put('xm.road.lead', roadServer.lead === 45 ? undefined : String(roadServer.lead));
      const savedServer = await apiJson('api/server', 'PUT', { ...server, attributes });
      setServer(savedServer);
      keepPreloaded('server', savedServer);
      if (roadSettings) {
        const next = { ...roadSettings, serverOff: [...roadOffAll] };
        await roadApi.saveSettings(next);
        setRoadSettings(next);
        keepPreloaded('roadSettings', next);
      }
      // the administrator's own account follows the same settings
      if (own !== undefined || user.attributes?.['xm.voiceStyle'] !== undefined) {
        const mine = { ...user.attributes };
        delete mine[TYPES_KEY];
        delete mine['xm.voiceLanguage'];
        delete mine['xm.voiceName'];
        delete mine['xm.voiceStyle'];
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

  // the road alerts of the list: for a customer only those the administrator left on
  const roadGroups = ROAD_GROUPS.map((g) => ({ ...g, items: admin ? g.items : g.items.filter((i) => !roadOffAll.has(i.key)) })).filter(
    (g) => g.items.length,
  );

  if (!admin) {
    return (
      <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]} keyboardShouldPersistTaps="handled">
        <Card title="Alert length" subtitle="Short: only what happened. Normal: the full sentence with the vehicle number.">
          <Chips options={STYLES} value={myStyle} onChange={(value) => !busy && setMyStyle(value)} />
          <Text style={ui.help}>{STYLE_EXAMPLE[myStyle]}</Text>
        </Card>
        <VoiceCars user={user} devices={devices} />
        <Card
          title="Voice alerts"
          subtitle={
            Platform.OS === 'ios'
              ? 'Spoken out loud while XMart Track is open. Closed: a notification that speaks the alert (sound on, no silent mode).'
              : 'Spoken out loud, also when XMart Track is closed.'
          }
        >
          {server && allOff ? (
            <Text style={ui.help}>Voice alerts are switched off for all accounts at the moment.</Text>
          ) : (
            <>
              <Heading title="Vehicle" />
              {VOICE_TYPES.map((type) => (
                <Row key={type.key} label={type.label} value={mine.includes(type.key)} onChange={(on) => setCustomerType(type.key, on)} disabled={busy} />
              ))}
              {roadGroups.map((group) => (
                <View key={group.key}>
                  <Heading title={group.title} />
                  {group.items.map((item) => (
                    <Row key={item.key} label={item.label} value={roadIsOn(item)} onChange={(on) => setRoadFeature(item.key, on, item.optIn)} disabled={busy} />
                  ))}
                </View>
              ))}
            </>
          )}
          {message ? <Text style={[ui.help, { marginTop: 6 }]}>{message}</Text> : null}
        </Card>
      </ScrollView>
    );
  }

  const cloudName = cloudOn ? voiceLabel(cloud.voice, cloudVoices.find((v) => v.name === cloud.voice)?.label) : '';
  const phoneIndex = shown.findIndex((v) => v.id === chosen);

  return (
    <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]} keyboardShouldPersistTaps="handled">
      <Card title="Alert length" subtitle="For all accounts (each customer can choose their own). Tap a speaker below to hear it.">
        <Chips options={STYLES} value={style} onChange={setStyle} />
        <Text style={ui.help}>{STYLE_EXAMPLE[style]}</Text>
        <Text style={ui.help}>Short alerts have no vehicle number, so one saved AI sound serves every vehicle (less credit).</Text>
      </Card>

      <VoiceCars user={user} devices={devices} />

      <Card title="Alerts for all accounts" subtitle="Customers see only these switches (and can turn them off for their own account). Tap a speaker to hear an alert once.">
        <SwitchRow label="Voice alerts on for everyone" value={!allOff} onValueChange={(on) => setAllOff(!on)} />
        <Heading title="Vehicle" />
        {VOICE_TYPES.map((type) => (
          <Row
            key={type.key}
            label={type.label}
            value={defaults.includes(type.key)}
            onChange={(on) => setDefaults(on ? [...new Set([...defaults, type.key])] : defaults.filter((t) => t !== type.key))}
            speaker={type.key}
            onTest={test}
            note={testNote}
          />
        ))}
        {roadGroups.map((group) => (
          <View key={group.key}>
            <Heading title={group.title} />
            {group.items.map((item) => (
              <Row
                key={item.key}
                label={item.label}
                value={!roadOffAll.has(item.key)}
                onChange={(on) => {
                  const next = new Set(roadOffAll);
                  if (on) next.delete(item.key);
                  else next.add(item.key);
                  setRoadOffAll(next);
                }}
                speaker={item.key}
                onTest={test}
                note={testNote}
                disabled={!roadSettings}
              />
            ))}
          </View>
        ))}
      </Card>

      <Card title="Road alert options" subtitle="For all accounts.">
        <Text style={ui.label}>Safe City cameras</Text>
        <Chips options={CAMERA_MODES} value={roadServer.camera} onChange={(camera) => setRoadServer({ ...roadServer, camera })} />
        <Text style={ui.help}>Smart: the first cameras of a trip and every camera when over speed.</Text>
        <Text style={[ui.label, { marginTop: 10 }]}>Camera warnings per trip (Smart)</Text>
        <Chips options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} value={roadServer.first} onChange={(first) => setRoadServer({ ...roadServer, first })} />
        <Text style={[ui.label, { marginTop: 10 }]}>Warn before a camera</Text>
        <Chips options={[30, 45, 60].map((n) => ({ value: n, label: `${n} s` }))} value={roadServer.lead} onChange={(lead) => setRoadServer({ ...roadServer, lead })} />
      </Card>

      <Card title="Online Urdu AI voice" subtitle={cloudOn && !pickCloud ? undefined : 'The server makes the sound and every phone plays the same AI voice. Needs the API key of the service.'}>
        {cloudOn && !pickCloud ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <MaterialIcons name="record-voice-over" size={22} color={colors.teal} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{cloudName}</Text>
              <Text style={ui.help}>{`${PROVIDERS.find((p) => p.value === cloud.provider)?.label} • ${keys.length} key${keys.length === 1 ? '' : 's'}${paused ? `, ${paused} without credit` : ''}`}</Text>
            </View>
            <Button title="Change" outline onPress={() => setPickCloud(true)} />
          </View>
        ) : (
          <>
            <Chips options={PROVIDERS} value={cloud.provider} onChange={(value) => value !== cloud.provider && setCloud({ ...cloud, provider: value, voice: '' })} />
            {cloud.provider !== 'off' ? (
              <>
                <Text style={[ui.help, { marginTop: 8 }]}>{`Key: ${WHERE[cloud.provider] || ''}`}</Text>
                {cloud.hasKey && !cloud.voice ? (
                  <Text style={{ color: colors.offline, fontWeight: '700', marginTop: 8 }}>
                    No AI voice chosen: phones use their own voice. Tap a voice in the list below to use it.
                  </Text>
                ) : null}
                {keys.map((k, index) => (
                  <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
                    <MaterialIcons name={k.paused ? 'error-outline' : 'vpn-key'} size={20} color={k.paused ? '#DC2626' : colors.teal} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={{ color: colors.text, fontWeight: '600' }}>{`Key ${index + 1}  ${k.hint}`}</Text>
                      <Text style={ui.help} numberOfLines={2}>{k.paused ? 'No credit / refused: skipped for 6 hours' : k.error ? `Last error: ${k.error}` : 'Working'}</Text>
                    </View>
                    <Pressable onPress={() => saveCloud({}, [k.id])} hitSlop={8} accessibilityLabel={`Remove key ${index + 1}`} style={{ padding: 6 }}>
                      <MaterialIcons name="delete-outline" size={22} color={colors.muted} />
                    </Pressable>
                  </View>
                ))}
                {keys.length ? <Text style={ui.help}>Several keys: when one has no credit left, the next one is used by itself.</Text> : null}
                {cloud.saved ? (
                  <View style={{ marginTop: 12 }}>
                    <Text style={ui.help}>
                      {`Saved sounds: ${cloud.saved.files || 0} (${((cloud.saved.bytes || 0) / 1048576).toFixed(1)} MB). A sentence is made by the AI once and then played again from the server, for every customer, without using credit. A changed sentence is made new by itself.`}
                    </Text>
                    {confirmClear ? (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <Button title="Yes, delete them" onPress={clearSaved} />
                        <Button title="Cancel" outline onPress={() => setConfirmClear(false)} />
                      </View>
                    ) : (
                      <Button title="Delete saved sounds (record again)" outline onPress={() => setConfirmClear(true)} />
                    )}
                  </View>
                ) : null}
                <TextInput
                  style={[ui.input, { marginTop: 10 }]}
                  placeholder={cloud.hasKey ? 'Add another API key (backup)' : 'API key'}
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
                      hearCloud(v.name);
                      chooseCloudVoice(v);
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
                <Button
                  title="Use this voice for everyone"
                  onPress={async () => {
                    await saveCloud({});
                    setPickCloud(false);
                  }}
                  disabled={!cloud.voice}
                />
              </View>
            ) : null}
          </>
        )}
        {cloudMessage ? <Text style={[ui.help, { marginTop: 6 }]}>{cloudMessage}</Text> : null}
      </Card>

      <Card title={cloudOn ? 'Phone voice (when the AI voice is not available)' : 'Phone voice'}>
        {!pickPhone ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <MaterialIcons name="phone-android" size={22} color={colors.teal} />
            <Text style={{ flex: 1, marginLeft: 10, color: colors.text, fontWeight: '600' }}>
              {chosenVoice ? `Urdu voice ${phoneIndex + 1}` : 'Phone default'}
            </Text>
            <Button title="Change" outline onPress={() => setPickPhone(true)} />
          </View>
        ) : (
          <>
            <Text style={ui.help}>Tap a voice to hear it. More voices: Settings → Text-to-speech → Google → Install voice data → Urdu.</Text>
            <Pressable
              onPress={() => {
                setChosen('');
                setPickPhone(false);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}
            >
              <MaterialIcons name={!chosenVoice ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={colors.teal} />
              <Text style={{ marginLeft: 10, color: colors.text, fontWeight: '600' }}>Phone default</Text>
            </Pressable>
            {shown.map((v, index) => (
              <Pressable
                key={v.id}
                onPress={() => {
                  setChosen(v.id);
                  speakWithVoice('overspeed', v, name);
                  setPickPhone(false);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}
              >
                <MaterialIcons name={chosen === v.id ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={colors.teal} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{`Urdu voice ${index + 1}`}</Text>
                  <Text style={ui.help} numberOfLines={1}>{`${v.language} • ${/network/i.test(v.id) ? 'needs internet' : 'works offline'}`}</Text>
                </View>
                <MaterialIcons name="play-circle-outline" size={26} color={colors.teal} />
              </Pressable>
            ))}
            {!shown.length ? <Text style={ui.help}>No Urdu voice found on this phone.</Text> : null}
          </>
        )}
      </Card>

      <Button title={busy ? 'Saving…' : 'Save for all accounts'} onPress={() => saveForAll(false)} disabled={busy || !server} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 10 }}>
        <Text style={[ui.help, { flex: 1 }]}>Customers who switched alerts off keep them off. To switch them on again for everyone:</Text>
        <Button title="Push to all" icon="campaign" outline onPress={() => saveForAll(true)} disabled={busy || !server} />
      </View>
      {message ? <Text style={[ui.help, { marginTop: 8, textAlign: 'center' }]}>{message}</Text> : null}

      <Card title="Road data" subtitle="Cameras, police reports, road closed / fog messages." style={{ marginTop: 12 }}>
        <Button title="Open road data" icon="admin-panel-settings" outline onPress={() => router.push('/road-admin')} />
      </Card>
    </ScrollView>
  );
}
