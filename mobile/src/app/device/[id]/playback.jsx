import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { api } from '../../../api/server';
import { colors, duration, formatDateTime, kmh, pkDate } from '../../../state/status';
import TrackMap from '../../../map/TrackMap';
import { useMatchedTrail } from '../../../map/roadMatch';
import { buildTimeline, positionAt } from '../../../map/playbackTimeline';
import { useApp } from '../../../state/AppState';
import { vehicleIcon } from '../../../state/vehicleLook';
import PlaybackCalendar, { pkDayKey, pkDayStart } from '../../../components/PlaybackCalendar';
import { playbackData } from '../../../state/prefetch';

// seconds of the drive played per second (WanWay Medium is about 30x)
const speeds = { Slow: 10, Medium: 30, Fast: 90 };
const PLAY_ZOOM = 16;
const TICK_MS = 50;
const WEEKDAY = ['Sun.', 'Mon.', 'Tue.', 'Wed.', 'Thu.', 'Fri.', 'Sat.'];
const pad = (n) => String(n).padStart(2, '0');
const shiftDay = (key, n) => pkDayKey(pkDayStart(key).getTime() + n * 864e5 + 3600000);
const time = (t) => new Date(t).getTime();
// [fixTime ms, lat, lon, speed, course, flags] from /api/xmart/track
const fromRow = ([fixTime, latitude, longitude, speed, course, flags]) => ({
  fixTime,
  latitude,
  longitude,
  speed,
  course,
  valid: Boolean(flags & 1),
  attributes: { motion: Boolean(flags & 2), ...(flags & 4 ? { ignition: Boolean(flags & 8) } : {}) },
});
const clock = (t) => {
  const d = pkDate(t);
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}\n${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Playback like WanWay: the calendar opens first (days without a track in grey); after a day is chosen
// its route loads. Every drive and parking in the list can be tapped: a drive plays only that drive,
// a parking shows that place.
export default function Playback() {
  const { id, day: dayParam } = useLocalSearchParams();
  const deviceId = Number(id);
  const insets = useSafeAreaInsets();
  const fromTrip = typeof dayParam === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayParam);
  const [day, setDay] = useState(fromTrip ? dayParam : null);
  const [calendarOpen, setCalendarOpen] = useState(!fromTrip);
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState([]);
  const [segments, setSegments] = useState([]);
  const [focus, setFocus] = useState(null); // the tapped drive or parking, null = whole day
  const [vt, setVt] = useState(0); // drive time (s) of the car on the timeline
  const [seek, setSeek] = useState({ vt: 0 });
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState('Medium');
  const [trackWidth, setTrackWidth] = useState(0);
  const [loadError, setLoadError] = useState(null);
  const [segmentsLoaded, setSegmentsLoaded] = useState(false);
  const playWhenReady = useRef(false);
  const focusRef = useRef(null);
  const cameraRef = useRef(null);
  const { positionOf, deviceById } = useApp();
  const device = deviceById(deviceId);
  const last = positionOf(deviceId);
  const today = pkDayKey(Date.now());

  const fit = (points) => {
    if (points.length < 2) return;
    const lngs = points.map((p) => p.longitude);
    const lats = points.map((p) => p.latitude);
    setTimeout(
      () =>
        cameraRef.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], {
          padding: { top: 50, right: 50, bottom: 50, left: 50 },
          duration: 600,
        }),
      300,
    );
  };

  useEffect(() => {
    if (!day) return undefined;
    let alive = true;
    const from = pkDayStart(day);
    const to = new Date(from.getTime() + 864e5 - 1);
    const query = `deviceId=${deviceId}&from=${from.toISOString()}&to=${to.toISOString()}`;
    setPlaying(false);
    setVt(0);
    setSeek({ vt: 0 });
    setFocus(null);
    setLoadError(null);
    setLoading(true);
    setRoute([]);
    setSegments([]);
    setSegmentsLoaded(false);
    playWhenReady.current = false;
    const long = { timeout: 60000 };
    // the reports load on their own: a slow or failed trips/stops report never hides the route.
    // The route comes from the small playback track (a few dozen KB); an older server: full report.
    // Today's data was usually loaded already when the vehicle was opened (prefetch).
    const data = playbackData(deviceId, day);
    data.track
      .then((rows) => rows.map(fromRow))
      .catch(() => api(`api/reports/route?${query}`, long))
      .then((all) => {
        if (!alive) return;
        // only real GPS fixes, in time order (trackers send stored points late after a signal loss)
        const gps = all.filter((p) => p.valid !== false && (p.latitude || p.longitude));
        const positions = (gps.length > 1 ? gps : all).sort((a, b) => time(a.fixTime) - time(b.fixTime));
        setRoute(positions);
        // a drive or parking tapped while the route was loading keeps the map where it is
        if (!focusRef.current) fit(positions);
      })
      .catch((e) => {
        if (!alive) return;
        setLoadError(`Route could not be loaded: ${String(e.message || e).slice(0, 120)}`);
      })
      .finally(() => alive && setLoading(false));
    Promise.all([data.trips.catch(() => []), data.stops.catch(() => [])]).then(([trips, stops]) => {
      if (!alive) return;
      setSegmentsLoaded(true);
      setSegments(
        [...trips.map((t) => ({ ...t, kind: 'trip' })), ...stops.map((s) => ({ ...s, kind: 'stop' }))].sort(
          (a, b) => time(a.startTime) - time(b.startTime),
        ),
      );
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, day]);

  focusRef.current = focus;

  // the points shown and played: the whole day, or only the tapped drive
  const shown = useMemo(() => {
    if (focus?.kind !== 'trip') return route;
    const start = time(focus.startTime) - 60000;
    const end = time(focus.endTime) + 60000;
    return route.filter((p) => time(p.fixTime) >= start && time(p.fixTime) <= end);
  }, [route, focus]);

  // the tapped drive's points are known (now or when the route arrives): it plays from its start
  useEffect(() => {
    if (focus?.kind !== 'trip' || shown.length < 2 || !playWhenReady.current) return undefined;
    playWhenReady.current = false;
    // like WanWay: the map goes close to the start of the drive and the car drives from there
    setVt(0);
    setSeek({ vt: 0, center: true, zoom: PLAY_ZOOM });
    const timer = setTimeout(() => setPlaying(true), 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, shown]);

  // playback steps through the vehicle's movements only: points where it stood still are skipped
  const frames = useMemo(() => {
    const moving = shown.filter((p) => p.speed > 1.5 || p.attributes?.motion === true);
    return moving.length > 1 ? moving : shown;
  }, [shown]);

  // the green line along the roads, and the timeline the car drives on
  const roadLine = useMatchedTrail(shown.length > 1 ? shown : null);
  const timeline = useMemo(() => buildTimeline(frames, roadLine), [frames, roadLine]);
  const total = timeline?.total || 0;

  const choose = (segment) => {
    setPlaying(false);
    if (focus && segment && focus.startTime === segment.startTime && focus.kind === segment.kind) {
      // tapped again: back to the whole day
      setFocus(null);
      setVt(0);
      setSeek({ vt: 0 });
      fit(route);
      return;
    }
    setFocus(segment);
    setVt(0);
    setSeek({ vt: 0 });
    if (segment.kind === 'trip') {
      // straight to the drive (its start and end are known before the route has loaded); it plays
      // as soon as its points are there
      if (segment.startLat || segment.startLon) {
        cameraRef.current?.easeTo({ center: [segment.startLon, segment.startLat], zoom: PLAY_ZOOM, duration: 600 });
      }
      playWhenReady.current = true;
    } else if (segment.latitude || segment.longitude) {
      cameraRef.current?.easeTo({ center: [segment.longitude, segment.latitude], zoom: 17, duration: 600 });
    }
  };

  const parked = focus?.kind === 'stop' ? focus : null;
  const current = parked ? { latitude: parked.latitude, longitude: parked.longitude, course: 0, fixTime: parked.startTime, speed: 0, travelled: 0 } : positionAt(timeline, vt);
  const totals = segments.reduce(
    (t, s) =>
      s.kind === 'trip'
        ? { ...t, driving: t.driving + s.duration, distance: t.distance + s.distance, max: Math.max(t.max, s.maxSpeed) }
        : { ...t, parking: t.parking + s.duration },
    { driving: 0, distance: 0, max: 0, parking: 0 },
  );
  // the stop numbers on the map pins, also shown on the parking cards
  const stopNumber = new Map(
    segments.filter((seg) => seg.kind === 'stop' && (seg.latitude || seg.longitude)).map((seg, i) => [seg.startTime, i + 1]),
  );
  const average = totals.driving > 0 ? (totals.distance / 1000 / (totals.driving / 3600000)) : 0;
  const progress = total > 0 ? Math.min(1, vt / total) : 0;
  const days = day ? [shiftDay(day, -1), day, shiftDay(day, 1)].filter((k) => k <= today) : [];

  const header = (
    <>
      <View style={styles.panel}>
        <Text style={styles.name} numberOfLines={1}>{device?.name || 'Vehicle'}</Text>
        <View style={styles.infoRow}>
          <MaterialIcons name="schedule" size={18} color={colors.text} />
          <Text style={styles.info}>{current ? formatDateTime(current.fixTime) : '-'}</Text>
          <MaterialIcons name="route" size={18} color={colors.text} />
          <Text style={styles.info}>{parked || !current ? '-' : `${(current.travelled / 1000).toFixed(2)}km`}</Text>
          <MaterialIcons name="speed" size={18} color={colors.text} />
          <Text style={styles.info}>{current ? `${kmh(current.speed)}km/h` : '-'}</Text>
        </View>
        <View style={styles.controls}>
          <Pressable
            style={[styles.play, !timeline && { opacity: 0.4 }]}
            onPress={() => {
              if (parked) setFocus(null);
              if (!playing && vt >= total) {
                setVt(0);
                setSeek({ vt: 0 });
              }
              setPlaying(!playing);
            }}
            disabled={!timeline}
          >
            <MaterialIcons name={playing ? 'pause' : 'play-arrow'} size={30} color="#FFF" />
          </Pressable>
          <Pressable
            style={styles.track}
            onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
            onPress={(e) => {
              const ratio = Math.min(Math.max(e.nativeEvent.locationX / (trackWidth || 1), 0), 1);
              if (timeline) {
                setVt(ratio * total);
                setSeek({ vt: ratio * total, center: true });
              }
            }}
          >
            <View style={styles.trackBar}>
              <View style={[styles.trackFill, { width: `${progress * 100}%` }]} />
            </View>
            <View style={[styles.knob, { left: `${progress * 100}%` }]} />
          </Pressable>
          <Pressable style={styles.speed} onPress={() => setSpeed(speed === 'Slow' ? 'Medium' : speed === 'Medium' ? 'Fast' : 'Slow')}>
            <Text style={styles.speedText}>{speed}</Text>
          </Pressable>
        </View>
        {focus && (
          <Pressable style={styles.focusBar} onPress={() => choose(focus)}>
            <MaterialIcons name={focus.kind === 'trip' ? 'directions-car' : 'local-parking'} size={16} color={colors.teal} />
            <Text style={styles.focusText} numberOfLines={1}>
              {`${focus.kind === 'trip' ? 'Playing one drive' : 'Parking'} from ${formatDateTime(focus.startTime, false).slice(11)}`}
            </Text>
            <Text style={styles.focusAll}>Show whole day</Text>
          </Pressable>
        )}
        <View style={styles.dayRow}>
          {days.map((key) => {
            const active = key === day;
            const weekday = WEEKDAY[new Date(`${key}T12:00:00Z`).getUTCDay()];
            return (
              <Pressable key={key} style={[styles.day, active && styles.dayActive]} onPress={() => setDay(key)}>
                <Text style={[styles.dayName, active && { color: '#FFF' }]}>{weekday}</Text>
                <Text style={[styles.dayDate, active && { color: '#FFF' }]}>{key.slice(5)}</Text>
              </Pressable>
            );
          })}
          <View style={{ flex: 1 }} />
          <Pressable style={styles.calendarButton} onPress={() => setCalendarOpen(true)} hitSlop={8}>
            <MaterialIcons name="event-note" size={30} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.summary}>
          {[
            ['directions-car', duration(totals.driving) || '0m', colors.moving],
            ['route', `${(totals.distance / 1000).toFixed(2)}km`, '#2563EB'],
            ['speed', `${Math.round(average)}km/h`, colors.amber],
            ['local-parking', duration(totals.parking) || '0m', '#2563EB'],
          ].map(([icon, text, color]) => (
            <View key={icon} style={styles.summaryItem}>
              <MaterialIcons name={icon} size={22} color={color} />
              <Text style={styles.summaryText}>{text}</Text>
            </View>
          ))}
        </View>
      </View>
      {loading && (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.teal} />
          <Text style={styles.muted}>Loading the route…</Text>
        </View>
      )}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <PlayMap
        cameraRef={cameraRef}
        initialViewState={last ? { center: [last.longitude, last.latitude], zoom: 14 } : { center: [69.3451, 30.3753], zoom: 4.5 }}
        trail={shown.length > 1 ? shown : null}
        roadLine={roadLine}
        timeline={timeline}
        playing={playing && !parked}
        rate={speeds[speed]}
        seek={seek}
        onProgress={setVt}
        onEnd={() => setPlaying(false)}
        carIcon={vehicleIcon(device, 'moving').key}
        deviceId={deviceId}
        hideCar={Boolean(parked)}
        marks={segments
          .filter((seg) => seg.kind === 'stop' && (seg.latitude || seg.longitude))
          .map((seg, i) => {
            const chosen = parked && parked.startTime === seg.startTime;
            return {
              id: `${seg.startTime}-${i}`,
              latitude: seg.latitude,
              longitude: seg.longitude,
              text: String(i + 1),
              label: chosen ? duration(seg.duration) : null,
              color: chosen ? colors.amber : undefined,
              onPress: () => choose(seg),
            };
          })}
      />
      <FlatList
        data={segments}
        keyExtractor={(s) => `${s.kind}-${s.startTime}`}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          loading || !day || !segmentsLoaded ? null : (
            <Text style={[styles.muted, { textAlign: 'center', padding: 24 }, loadError && { color: colors.offline }]}>
              {loadError || (route.length > 1 ? `No drives this day (${route.length} GPS points, the vehicle did not drive)` : 'No track this day')}
            </Text>
          )
        }
        renderItem={({ item }) => {
          const active = focus && focus.kind === item.kind && focus.startTime === item.startTime;
          const trip = item.kind === 'trip';
          return (
            <Pressable style={[styles.card, active && styles.cardActive]} onPress={() => choose(item)}>
              <Text style={styles.cardTime}>{clock(item.startTime)}</Text>
              <View style={[styles.cardIcon, { backgroundColor: trip ? '#22C55E' : '#2563EB' }]}>
                {trip ? <MaterialIcons name="directions-car" size={24} color="#FFF" /> : <Text style={styles.pText}>P</Text>}
                {!trip && stopNumber.has(item.startTime) ? <Text style={styles.stopNo}>{stopNumber.get(item.startTime)}</Text> : null}
              </View>
              <View style={styles.cardBody}>
                {trip ? (
                  <>
                    <View style={styles.cardRow}>
                      <Stat icon="schedule" text={duration(item.duration)} />
                      <Stat icon="route" text={`${(item.distance / 1000).toFixed(2)}km`} />
                    </View>
                    <View style={styles.cardRow}>
                      <Stat icon="speed" text={`${kmh(item.averageSpeed)}km/h`} />
                      <Stat icon="shutter-speed" text={`${kmh(item.maxSpeed)}km/h max`} />
                    </View>
                  </>
                ) : (
                  <>
                    <View style={styles.cardRow}>
                      <Stat icon="schedule" text={duration(item.duration)} />
                      {item.engineHours > 0 ? <Stat icon="vpn-key" text={duration(item.engineHours)} color="#22C55E" /> : <View style={{ flex: 1 }} />}
                    </View>
                    {item.address ? <Text style={styles.address} numberOfLines={3}>{item.address}</Text> : null}
                  </>
                )}
              </View>
              <MaterialIcons name={active ? 'play-circle-filled' : 'chevron-right'} size={24} color={active ? colors.teal : '#94A3B8'} />
            </Pressable>
          );
        }}
      />
      <PlaybackCalendar
        visible={calendarOpen}
        deviceId={deviceId}
        value={day || today}
        onClose={() => {
          setCalendarOpen(false);
          if (!day) setDay(today);
        }}
        onPick={(key) => {
          setCalendarOpen(false);
          setDay(key);
        }}
      />
    </View>
  );
}

// The map of the playback. The car's smooth movement (20 times a second) lives here, so the list
// below is not drawn again for every step. While playing, the map stays close and moves with the car.
function PlayMap({ cameraRef, initialViewState, trail, roadLine, timeline, playing, rate, seek, onProgress, onEnd, carIcon, deviceId, hideCar, marks }) {
  const vtRef = useRef(0);
  const wasPlaying = useRef(false);
  const [car, setCar] = useState(null);
  const report = useRef({ onProgress, onEnd });
  report.current = { onProgress, onEnd };

  // a new place on the timeline: a new day or drive, or a tap on the slider
  const lastSeek = useRef(null);
  useEffect(() => {
    if (lastSeek.current === seek) {
      // only the timeline changed (the road line arrived): the car stays where it is in time
      setCar(positionAt(timeline, vtRef.current));
      return;
    }
    lastSeek.current = seek;
    vtRef.current = seek.vt;
    const p = positionAt(timeline, seek.vt);
    setCar(p);
    if (p && seek.center) {
      cameraRef.current?.easeTo({ center: [p.longitude, p.latitude], ...(seek.zoom ? { zoom: seek.zoom } : {}), duration: 600 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seek, timeline]);

  useEffect(() => {
    if (!playing || !timeline) {
      wasPlaying.current = false;
      return undefined;
    }
    let last = Date.now();
    let lastReport = 0;
    const start = positionAt(timeline, vtRef.current);
    // zoom in when play starts (not when only the speed changes, the user may have zoomed)
    const zoomIn = !wasPlaying.current;
    wasPlaying.current = true;
    if (start && zoomIn) cameraRef.current?.easeTo({ center: [start.longitude, start.latitude], zoom: PLAY_ZOOM, duration: 600 });
    let lastCamera = zoomIn ? last + 400 : 0; // the zoom-in finishes first
    const timer = setInterval(() => {
      const now = Date.now();
      vtRef.current = Math.min(timeline.total, vtRef.current + ((now - last) / 1000) * rate);
      last = now;
      const end = vtRef.current >= timeline.total;
      const p = positionAt(timeline, vtRef.current);
      setCar(p);
      if (now - lastCamera >= 300) {
        lastCamera = now;
        cameraRef.current?.easeTo({ center: [p.longitude, p.latitude], duration: 320, easing: 'linear' });
      }
      if (end || now - lastReport >= 250) {
        lastReport = now;
        report.current.onProgress(vtRef.current);
      }
      if (end) report.current.onEnd();
    }, TICK_MS);
    return () => {
      clearInterval(timer);
      report.current.onProgress(vtRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, timeline, rate]);

  return (
    <TrackMap
      ref={cameraRef}
      style={{ height: '40%' }}
      initialViewState={initialViewState}
      trail={trail}
      roadLine={trail ? roadLine : null}
      trailColor="#16A34A"
      smooth={false}
      marks={marks}
      cars={car && !hideCar ? [{ id: deviceId, latitude: car.latitude, longitude: car.longitude, course: car.course, state: 'moving', icon: carIcon }] : []}
    />
  );
}

const Stat = ({ icon, text, color }) => (
  <View style={styles.stat}>
    <MaterialIcons name={icon} size={18} color={color || colors.text} />
    <Text style={[styles.statText, color && { color }]}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.card, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, borderTopLeftRadius: 18, borderTopRightRadius: 18, marginTop: -14 },
  name: { fontSize: 20, fontWeight: '800', color: '#0F3D6E', marginTop: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  info: { color: '#1677FF', fontWeight: '600', marginRight: 10, fontSize: 14 },
  muted: { color: colors.muted, fontWeight: '500' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#111', alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 28, justifyContent: 'center' },
  trackBar: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  trackFill: { height: 8, backgroundColor: '#1677FF' },
  knob: { position: 'absolute', width: 20, height: 20, marginLeft: -10, borderRadius: 10, backgroundColor: '#1677FF', borderWidth: 3, borderColor: '#FFF' },
  speed: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 2, borderColor: '#111' },
  speedText: { fontWeight: '800', color: '#111' },
  focusBar: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: `${colors.teal}14` },
  focusText: { flex: 1, color: colors.teal, fontWeight: '700', fontSize: 13 },
  focusAll: { color: colors.teal, fontWeight: '800', fontSize: 13 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  day: { width: 64, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  dayActive: { backgroundColor: '#1677FF', borderColor: '#1677FF' },
  dayName: { fontSize: 12, color: colors.muted },
  dayDate: { fontSize: 15, fontWeight: '800', color: colors.text },
  calendarButton: { padding: 6 },
  summary: { flexDirection: 'row', borderWidth: 1.5, borderColor: '#0F3D6E', borderRadius: 12, paddingVertical: 12, marginVertical: 10 },
  summaryItem: { flex: 1, alignItems: 'center', gap: 4 },
  summaryText: { fontWeight: '800', color: colors.text, fontSize: 15 },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 10, marginTop: 8, paddingHorizontal: 12, paddingVertical: 12, backgroundColor: colors.card, borderRadius: 12, borderWidth: 1.5, borderColor: 'transparent' },
  cardActive: { borderColor: colors.teal },
  cardTime: { width: 46, color: colors.muted, fontSize: 13, lineHeight: 18 },
  cardIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stopNo: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#0F3D6E', color: '#FFF', fontSize: 11, fontWeight: '800', textAlign: 'center', lineHeight: 18, paddingHorizontal: 3, overflow: 'hidden' },
  pText: { color: '#FFF', fontSize: 22, fontWeight: '900' },
  cardBody: { flex: 1, gap: 6 },
  cardRow: { flexDirection: 'row' },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  statText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  address: { color: colors.muted, fontSize: 13 },
});
