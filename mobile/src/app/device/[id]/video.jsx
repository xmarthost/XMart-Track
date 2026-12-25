import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { api, freshToken, getBase } from '../../../api/server';
import { useApp } from '../../../state/AppState';
import { colors, formatDateTime, getState, pkDate, stateInfo } from '../../../state/status';
import { vehicleIcon } from '../../../state/vehicleLook';
import { cameraList, videoChannels } from '../../../state/trackerSetup';
import TrackMap from '../../../map/TrackMap';
import { useAddress } from '../../../components/VehicleSheet';
import { Chips, useContentStyle } from '../../../components/ui';

const pad = (n) => String(n).padStart(2, '0');
const clock = (t) => {
  const d = pkDate(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const mb = (bytes) => `${Math.round((bytes || 0) / 1048576)} MB`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const QUALITY = [
  { value: 1, label: 'Smooth 360p' },
  { value: 0, label: 'HD 720p' },
];

// The camera sends video only after a request; the server turns it into HLS. Wait until the first
// pieces are there (the camera needs a few seconds to connect), then the player starts.
async function openStream(deviceId, channel, quality, range) {
  const query = range ? `&from=${range.from}&to=${range.to}` : '';
  await api(`api/stream/${deviceId}/${channel}/start?stream=${quality}${query}`, { method: 'POST' });
  for (let i = 0; i < 30; i += 1) {
    await sleep(1000);
    const list = await api(`api/stream/${deviceId}/${channel}/live.m3u8`, { raw: true }).catch(() => '');
    if (String(list).includes('.ts')) return true;
  }
  return false;
}

function Player({ uri, headers, muted, paused, viewRef }) {
  const source = { uri, headers, contentType: uri.includes('.m3u8') ? 'hls' : 'auto' };
  const [info, setInfo] = useState('Loading video…');
  const player = useVideoPlayer(source, (p) => {
    p.muted = true;
    p.play();
  });
  // live video: a missed piece (slow network) stops the phone player with an error; load it again
  useEffect(() => {
    let timer;
    const subscription = player.addListener('statusChange', ({ status, error }) => {
      setInfo(status === 'error' ? `Player error: ${error?.message || 'unknown'}` : status === 'loading' ? 'Loading video…' : '');
      if (status !== 'error') return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          if (player.replaceAsync) player.replaceAsync(source).then(() => player.play()).catch(() => {});
          else {
            player.replace(source);
            player.play();
          }
        } catch {
          // the screen was closed
        }
      }, 1500);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [player, paused]);
  // textureView: on Android the default surface view shows black inside a scrolling screen
  return (
    <>
      <VideoView
        ref={viewRef}
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={false}
        surfaceType="textureView"
        fullscreenOptions={{ enable: true, orientation: 'landscape' }}
      />
      {!!info && (
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.message}>{info}</Text>
        </View>
      )}
    </>
  );
}

// One camera: CH label, state, and the WanWay-style buttons (pause, photo, record, sound, full screen).
function Channel({ deviceId, channel, quality, headers, token, from, to, height, onClose }) {
  const [state, setState] = useState('connecting');
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [recording, setRecording] = useState(null);
  const [tick, setTick] = useState(0);
  const viewRef = useRef(null);
  // the login goes in the link: the phone player can lose a login header (for example on a redirect),
  // and the server adds the same token to the links of the video pieces
  const uri = `${getBase()}/api/stream/${deviceId}/${channel}/live.m3u8${token ? `?token=${encodeURIComponent(token)}` : ''}`;

  useEffect(() => {
    let active = true;
    setState('connecting');
    const range = from ? { from: new Date(from).toISOString(), to: new Date(to).toISOString() } : null;
    openStream(deviceId, channel, quality, range)
      .then((ok) => active && setState(ok ? 'live' : 'nosignal'))
      .catch((error) => active && setState(error.status === 400 || error.status === 500 ? 'offline' : 'nosignal'));
    return () => {
      active = false;
      api(`api/stream/${deviceId}/${channel}/stop${range ? '?playback=true' : ''}`, { method: 'POST' }).catch(() => {});
    };
  }, [deviceId, channel, quality, from, to, tick]);

  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(() => setRecording((r) => r && { ...r, seconds: r.seconds + 1 }), 1000);
    return () => clearInterval(timer);
  }, [recording?.file]); // eslint-disable-line react-hooks/exhaustive-deps

  const photo = () =>
    api(`api/stream/${deviceId}/${channel}/photo`, { method: 'POST' })
      .then(() => Alert.alert('Photo', `CH${channel}: the camera is taking a photo. It shows under "Photos & clips" in a few seconds.`))
      .catch(() => Alert.alert('Photo', 'The camera is not connected.'));

  const record = async () => {
    if (recording) {
      await api(`api/stream/${deviceId}/${channel}/record?stop=true`, { method: 'POST' }).catch(() => {});
      setRecording(null);
      Alert.alert('Saved', `CH${channel} clip saved under "Photos & clips".`);
      return;
    }
    try {
      const result = await api(`api/stream/${deviceId}/${channel}/record`, { method: 'POST' });
      setRecording({ file: result.file, seconds: 0 });
    } catch {
      Alert.alert('Record', 'Wait until the video shows, then record.');
    }
  };

  const message = { connecting: 'Connecting to camera…', offline: 'Camera offline', nosignal: 'No video from this camera' }[state];

  return (
    <View style={[styles.tile, { height }]}>
      {state === 'live' && <Player uri={uri} headers={headers} muted={muted} paused={paused} viewRef={viewRef} />}
      {state !== 'live' && (
        <Pressable style={styles.center} onPress={() => state !== 'connecting' && setTick((t) => t + 1)}>
          {state === 'connecting' ? <ActivityIndicator color="#FFF" /> : <MaterialIcons name="videocam-off" size={28} color="#94A3B8" />}
          <Text style={styles.message}>{message}</Text>
          {state !== 'connecting' && <Text style={styles.retry}>Tap to try again</Text>}
        </Pressable>
      )}
      <View style={styles.tileTop}>
        <Text style={styles.chLabel}>{`CH${channel}`}</Text>
        {state === 'live' && <View style={styles.liveDot} />}
        {recording && <Text style={styles.rec}>{`● REC ${pad(Math.floor(recording.seconds / 60))}:${pad(recording.seconds % 60)}`}</Text>}
        <View style={{ flex: 1 }} />
        {onClose && (
          <Pressable onPress={onClose} hitSlop={8}>
            <MaterialIcons name="close" size={18} color="#FFF" />
          </Pressable>
        )}
      </View>
      <View style={styles.tileBar}>
        {[
          [paused ? 'play-arrow' : 'pause', () => setPaused(!paused)],
          ['photo-camera', photo],
          [recording ? 'stop-circle' : 'fiber-manual-record', record, recording ? '#EF4444' : '#FFF'],
          [muted ? 'volume-off' : 'volume-up', () => setMuted(!muted)],
          ['fullscreen', () => viewRef.current?.enterFullscreen()],
        ].map(([icon, onPress, color]) => (
          <Pressable key={icon} onPress={onPress} hitSlop={6} disabled={state !== 'live'} style={{ opacity: state === 'live' ? 1 : 0.4 }}>
            <MaterialIcons name={icon} size={20} color={color || '#FFF'} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Recordings on the camera's memory card for one day; a tap plays it in the big player.
function Recordings({ deviceId, channels, onPlay }) {
  const [day, setDay] = useState(0);
  const [channel, setChannel] = useState(0);
  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async () => {
    setLoading(true);
    setFiles(null);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - day);
    const end = new Date(start.getTime() + 864e5 - 1000);
    try {
      await api(`api/stream/${deviceId}/recordings?channel=${channel}&from=${start.toISOString()}&to=${end.toISOString()}`, { method: 'POST' });
      for (let i = 0; i < 20; i += 1) {
        await sleep(1000);
        const list = await api(`api/stream/${deviceId}/recordings`).catch(() => null);
        if (Array.isArray(list)) {
          setFiles(list.sort((a, b) => new Date(b.start) - new Date(a.start)));
          return;
        }
      }
      setFiles([]);
    } catch {
      Alert.alert('Recordings', 'The camera is not connected.');
    } finally {
      setLoading(false);
    }
  }, [deviceId, day, channel]);

  useEffect(() => {
    search();
  }, [search]);

  return (
    <View>
      <Chips options={[{ value: 0, label: 'Today' }, { value: 1, label: 'Yesterday' }, { value: 2, label: '2 days ago' }]} value={day} onChange={setDay} />
      <View style={{ height: 8 }} />
      <Chips options={[{ value: 0, label: 'All cameras' }, ...channels.map((ch) => ({ value: ch, label: `CH${ch}` }))]} value={channel} onChange={setChannel} />
      {loading && <ActivityIndicator color={colors.teal} style={{ marginTop: 18 }} />}
      {files && files.length === 0 && <Text style={styles.empty}>No recordings on the memory card for this day.</Text>}
      {files?.map((file) => (
        <Pressable key={`${file.channel}-${file.start}`} style={styles.fileRow} onPress={() => onPlay(file)}>
          <View style={[styles.fileIcon, file.alarm && { backgroundColor: '#FEE2E2' }]}>
            <MaterialIcons name={file.alarm ? 'warning' : 'play-circle-outline'} size={24} color={file.alarm ? '#DC2626' : colors.teal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fileTitle}>{`CH${file.channel}  ${clock(file.start)} – ${clock(file.end)}`}</Text>
            <Text style={styles.fileMeta}>{`${file.stream === 2 ? 'Sub stream' : 'Main stream'} • ${mb(file.size)}${file.alarm ? ' • Alarm' : ''}`}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={colors.muted} />
        </Pressable>
      ))}
    </View>
  );
}

// Photos taken by the camera and clips recorded from the live video (kept on the server).
function Gallery({ deviceId, headers, onOpenClip }) {
  const [files, setFiles] = useState(null);
  const [photo, setPhoto] = useState(null);
  const insets = useSafeAreaInsets();
  const load = useCallback(() => api(`api/stream/${deviceId}/files`).then(setFiles).catch(() => setFiles([])), [deviceId]);
  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, [load]);
  if (!files) return <ActivityIndicator color={colors.teal} style={{ marginTop: 18 }} />;
  if (!files.length) return <Text style={styles.empty}>No photos or clips yet. Use the camera and record buttons on the video.</Text>;
  return (
    <View style={styles.gallery}>
      {files.map((file) => (
        <Pressable
          key={file.name}
          style={styles.thumb}
          onPress={() => (file.type === 'photo' ? setPhoto(file) : onOpenClip(file))}
        >
          {file.type === 'photo' ? (
            <Image source={{ uri: `${getBase()}/${file.url}`, headers }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <MaterialIcons name={file.storage === 'cloud' ? 'cloud-done' : 'movie'} size={30} color="#FFF" />
            </View>
          )}
          <Text style={styles.thumbText} numberOfLines={1}>
            {file.name.replace(/\.(jpg|ts|mp4)$/, '')}
          </Text>
        </Pressable>
      ))}
      <Modal visible={Boolean(photo)} transparent animationType="fade" onRequestClose={() => setPhoto(null)}>
        <View style={[styles.photoView, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
          {photo && <Image source={{ uri: `${getBase()}/${photo.url}`, headers }} style={{ flex: 1 }} resizeMode="contain" />}
          <Text style={styles.photoName}>{photo?.name}</Text>
          <Pressable style={styles.photoClose} onPress={() => setPhoto(null)}>
            <MaterialIcons name="close" size={22} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Close</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

function ClipPlayer({ uri, headers, onClose }) {
  const player = useVideoPlayer({ uri, headers }, (p) => p.play());
  return (
    <View style={[styles.tile, { height: 220, marginBottom: 10 }]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls fullscreenOptions={{ enable: true, orientation: 'landscape' }} />
      <Pressable style={styles.clipClose} onPress={onClose} hitSlop={8}>
        <MaterialIcons name="close" size={20} color="#FFF" />
      </Pressable>
    </View>
  );
}

// Video (like WanWay): map on top, the cameras below (2 x 2), recordings on the memory card,
// photos and recorded clips, and the vehicle's status.
export default function Video() {
  const { id } = useLocalSearchParams();
  const deviceId = Number(id);
  const { deviceById, positions, fleet } = useApp();
  const device = deviceById(deviceId);
  const position = positions[deviceId] || fleet.positions?.[deviceId];
  const address = useAddress(position);
  const contentStyle = useContentStyle();
  const { width } = useWindowDimensions();
  const [missing, setMissing] = useState([]);
  const cameras = cameraList(device, position, missing);
  const hidden = Array.from({ length: Math.max(videoChannels(device, position), 1) }, (_, i) => i + 1).filter((ch) => !cameras.includes(ch));
  const [headers, setHeaders] = useState(null);
  const [videoToken, setVideoToken] = useState('');
  const [tab, setTab] = useState('live');
  const [quality, setQuality] = useState(1);
  const [single, setSingle] = useState(null);
  const [playback, setPlayback] = useState(null);
  const [clip, setClip] = useState(null);
  const [today, setToday] = useState(null);

  useEffect(() => {
    freshToken().then((token) => {
      setVideoToken(token || '');
      setHeaders(token ? { Authorization: `Bearer ${token}` } : {});
    });
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    api(`api/reports/summary?deviceId=${deviceId}&from=${start.toISOString()}&to=${new Date().toISOString()}`)
      .then((rows) => setToday(rows?.[0]?.distance))
      .catch(() => {});
  }, [deviceId]);

  // cameras without a picture (not plugged in) are found by the server about 30 s after the video was opened
  useEffect(() => {
    const load = () => api(`api/stream/${deviceId}/channels`).then((r) => setMissing(r?.missing || [])).catch(() => {});
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [deviceId]);

  const showAllCameras = () => {
    setMissing([]);
    api(`api/stream/${deviceId}/channels/reset`, { method: 'POST' }).catch(() => {});
  };

  if (!device) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  const state = getState(device, position);
  const info = stateInfo(device, position);
  const look = vehicleIcon(device, state);
  const tileWidth = (width - 24 - 6) / 2;
  const list = single ? [single] : cameras;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: device.name }} />
      <TrackMap
        style={{ height: 190 }}
        initialViewState={position ? { center: [position.longitude, position.latitude], zoom: 15 } : { center: [69.3451, 30.3753], zoom: 4.5 }}
        cars={position ? [{ id: device.id, latitude: position.latitude, longitude: position.longitude, course: position.course, speed: position.speed, state, icon: look.key, opacity: look.opacity }] : []}
      />
      <ScrollView contentContainerStyle={[contentStyle, { padding: 12 }]}>
        <View style={styles.tabs}>
          {[
            ['live', 'Live', 'videocam'],
            ['recordings', 'Playback', 'history'],
            ['gallery', 'Photos & clips', 'photo-library'],
          ].map(([key, label, icon]) => (
            <Pressable key={key} style={[styles.tab, tab === key && styles.tabActive]} onPress={() => setTab(key)}>
              <MaterialIcons name={icon} size={18} color={tab === key ? '#FFF' : colors.teal} />
              <Text style={[styles.tabText, tab === key && { color: '#FFF' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {headers && tab === 'live' && (
          <>
            <View style={styles.toolbar}>
              <Chips options={QUALITY} value={quality} onChange={setQuality} />
              <Pressable onPress={() => setSingle(single ? null : cameras[0])} style={styles.layoutButton}>
                <MaterialIcons name={single ? 'grid-view' : 'crop-square'} size={20} color={colors.teal} />
              </Pressable>
            </View>
            {single && (
              <View style={styles.channelPick}>
                {cameras.map((ch) => (
                  <Pressable key={ch} onPress={() => setSingle(ch)} style={[styles.chPick, single === ch && styles.chPickActive]}>
                    <Text style={[styles.chPickText, single === ch && { color: '#FFF' }]}>{`CH${ch}`}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View style={styles.grid}>
              {list.map((ch) => (
                <View key={`${ch}-${quality}`} style={{ width: single ? '100%' : tileWidth }}>
                  <Channel deviceId={deviceId} channel={ch} quality={quality} headers={headers} token={videoToken} height={single ? 220 : tileWidth * 0.62} />
                </View>
              ))}
            </View>
            {hidden.length > 0 && !single && (
              <Pressable onPress={showAllCameras} style={{ paddingVertical: 10 }}>
                <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>
                  {`${hidden.map((ch) => `CH${ch}`).join(', ')} hidden: no camera connected. `}
                  <Text style={{ color: colors.teal, fontWeight: '700' }}>Show all cameras</Text>
                </Text>
              </Pressable>
            )}
          </>
        )}

        {headers && tab === 'recordings' && (
          <>
            {playback && (
              <View style={{ marginBottom: 10 }}>
                <Text style={styles.playTitle}>{`CH${playback.channel}  ${formatDateTime(playback.start, false)} – ${clock(playback.end)}`}</Text>
                <Channel
                  key={`${playback.channel}-${playback.start}`}
                  deviceId={deviceId}
                  channel={playback.channel}
                  quality={playback.stream === 2 ? 1 : 0}
                  headers={headers}
                  token={videoToken}
                  from={playback.start}
                  to={playback.end}
                  height={220}
                  onClose={() => setPlayback(null)}
                />
              </View>
            )}
            <Recordings deviceId={deviceId} channels={cameras} onPlay={setPlayback} />
          </>
        )}

        {headers && tab === 'gallery' && (
          <>
            {clip && <ClipPlayer key={clip.name} uri={`${getBase()}/${clip.url}`} headers={headers} onClose={() => setClip(null)} />}
            <Gallery deviceId={deviceId} headers={headers} onOpenClip={setClip} />
          </>
        )}

        <View style={styles.status}>
          <View style={styles.statusRow}>
            <Text style={[styles.statusPill, { color: colors[state], backgroundColor: `${colors[state]}1A` }]}>{`${info.label} ${info.badge}`}</Text>
            <Text style={styles.statusKm}>{today != null ? `Distance today ${(today / 1000).toFixed(1)} km` : ''}</Text>
          </View>
          <View style={styles.statusLine}>
            <MaterialIcons name="place" size={18} color={colors.teal} />
            <Text style={styles.statusText}>{position ? address || `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}` : 'No location yet'}</Text>
          </View>
          <View style={styles.statusLine}>
            <MaterialIcons name="schedule" size={18} color={colors.teal} />
            <Text style={styles.statusText}>{`Location time  ${position ? formatDateTime(position.fixTime) : '--'}`}</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  tab: { flex: 1, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, borderRadius: 10, borderWidth: 1, borderColor: colors.teal },
  tabActive: { backgroundColor: colors.teal },
  tabText: { color: colors.teal, fontWeight: '700', fontSize: 12.5 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  layoutButton: { padding: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.teal },
  channelPick: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  chPick: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.teal },
  chPickActive: { backgroundColor: colors.teal },
  chPickText: { color: colors.teal, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { backgroundColor: '#0B1220', borderRadius: 10, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8 },
  message: { color: '#CBD5E1', fontSize: 12, marginTop: 6, textAlign: 'center' },
  retry: { color: '#5EEAD4', fontSize: 11, marginTop: 4 },
  tileTop: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: 'rgba(0,0,0,0.35)' },
  chLabel: { color: '#FFF', fontWeight: '800', fontSize: 12 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  rec: { color: '#F87171', fontWeight: '800', fontSize: 11 },
  tileBar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 5, backgroundColor: 'rgba(0,0,0,0.45)' },
  playTitle: { fontWeight: '700', color: colors.text, marginBottom: 6 },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 18, lineHeight: 20 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 12, padding: 10, marginTop: 8 },
  fileIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#CCFBF1', alignItems: 'center', justifyContent: 'center' },
  fileTitle: { fontWeight: '700', color: colors.text },
  fileMeta: { color: colors.muted, fontSize: 12, marginTop: 2 },
  gallery: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  thumb: { width: '32%', aspectRatio: 1.2, borderRadius: 8, overflow: 'hidden', backgroundColor: '#0B1220', justifyContent: 'flex-end' },
  thumbText: { color: '#FFF', fontSize: 9, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 4, paddingVertical: 2 },
  photoView: { flex: 1, backgroundColor: '#000', paddingHorizontal: 8 },
  photoName: { color: '#CBD5E1', textAlign: 'center', marginTop: 8 },
  photoClose: { flexDirection: 'row', gap: 6, alignSelf: 'center', alignItems: 'center', marginTop: 10, paddingHorizontal: 22, paddingVertical: 10, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)' },
  clipClose: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 14, padding: 3 },
  status: { backgroundColor: colors.card, borderRadius: 14, padding: 12, marginTop: 12, gap: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusPill: { fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden' },
  statusKm: { color: colors.text, fontWeight: '600' },
  statusLine: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  statusText: { flex: 1, color: colors.text, lineHeight: 20 },
});
