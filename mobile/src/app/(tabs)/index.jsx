import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Image, Modal, Platform, Pressable, StyleSheet, Text, TextInput, ToastAndroid, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { isAdmin, isManager } from '../../state/role';
import { useApp } from '../../state/AppState';
import { colors, getState, stateInfo } from '../../state/status';
import VehicleSheet from '../../components/VehicleSheet';
import MapButtons from '../../components/MapButtons';
import RoadMapButtons from '../../components/RoadMapButtons';
import { LOCATION_FEATURES } from '../../api/road';
import PullToRefresh from '../../components/PullToRefresh';
import CustomerPicker from '../../components/CustomerPicker';
import TrackMap from '../../map/TrackMap';
import { moveInfo } from '../../map/smoothMotion';
import { findStyle, mapStyles } from '../../map/mapStyles';
import { chooseMapStyle, setTraffic, useMapState } from '../../map/mapState';
import { vehicleIcon } from '../../state/vehicleLook';
import { useLayout } from '../../state/theme';
import { DashboardHome, SimpleHome, SplitHome } from '../../components/HomeLayouts';
import { PRO_BAR_HEIGHT, PRO_TOP_HEIGHT, ProActionBar, ProCallout, ProTopCard } from '../../components/ProVehicle';

// tabs count by the state shown on each row (online = moving, idle or static)
const tabs = [
  { key: 'all', label: 'All' },
  { key: 'online', label: 'Online' },
  { key: 'moving', label: 'Moving' },
  { key: 'offline', label: 'Offline' },
  { key: 'inactive', label: 'Inactive' },
];
const tabOf = (state) => (state === 'moving' || state === 'idle' || state === 'static' ? 'online' : state);
const STREET_ZOOM = 16;
// Classic shows a little more of the area around the car
const CLASSIC_ZOOM_OUT = 0.15;
// how the map screen looks in each layout: header + tabs, map buttons, vehicle card
const looks = {
  classic: { header: true, buttons: 'sides', sheet: 'full' },
  list: { header: true, buttons: 'sides', sheet: 'full' },
  fullmap: { header: false, buttons: 'bar', sheet: 'compact' },
  dashboard: { header: true, buttons: 'column', sheet: 'compact' },
  split: { header: true, buttons: 'column', sheet: 'compact' },
  simple: { header: true, buttons: 'big', sheet: 'large' },
  pro: { header: true, buttons: 'column', sheet: 'pro' },
};
// where the road alert buttons sit (left side, below the layout's own map buttons)
const ROAD_BUTTONS_TOP = { sides: 270, column: 14, bar: 64, big: 14 };
const BAR_SPACE = 84; // the Full Map option bar and its margin
const homeLabel = { classic: 'List', list: 'List', fullmap: 'Vehicles', pro: 'Vehicles', dashboard: 'Dashboard', split: 'Split', simple: 'Vehicles' };

export default function Monitor() {
  const { user, homeUser, devices: ownDevices, positions: ownPositions, trails, selectedId, setSelectedId, refresh, loaded, fleet, fleetMode, setFleetMode } = useApp();
  const [pickerOpen, setPickerOpen] = useState(false);
  // dealer / admin, or inside a customer's account: the header name opens the account switcher
  const canSwitch = isManager(user) || Boolean(homeUser);
  // dealer / admin: own vehicles, or with every customer's, or one customer's (CustomerPicker)
  const devices = useMemo(() => {
    if (fleetMode == null) return ownDevices;
    if (fleetMode === 'all') return { ...fleet.devices, ...ownDevices };
    return Object.fromEntries(
      Object.values(fleet.devices)
        .filter((d) => (fleet.owners[d.id] || []).includes(fleetMode))
        .map((d) => [d.id, ownDevices[d.id] || d]),
    );
  }, [fleetMode, fleet, ownDevices]);
  const positions = useMemo(
    () => (fleetMode == null ? ownPositions : { ...fleet.positions, ...ownPositions }),
    [fleetMode, fleet, ownPositions],
  );
  const ownerNames = (id) => (fleet.owners[id] || []).map((o) => fleet.names[o]).filter(Boolean).join(', ');
  const modeTitle = fleetMode == null ? null : fleetMode === 'all' ? "All, with customers' vehicles" : fleet.names[fleetMode] || 'Customer';
  const layout = useLayout();
  // 'list' = the layout's home screen, 'map' = the full map; Classic opens on the map
  const look = looks[layout] || looks.classic;
  const streetZoom = STREET_ZOOM - ((layout || 'classic') === 'classic' ? CLASSIC_ZOOM_OUT : 0);
  // the app always opens on the vehicle list (like WanWay); the map is one tap away
  const [view, setView] = useState('list');
  const [focusId, setFocusId] = useState(null);
  const [calloutOpen, setCalloutOpen] = useState(true);
  const [showNames, setShowNames] = useState(false); // names of all vehicles on the map
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [tab, setTab] = useState('all');
  const [keyword, setKeyword] = useState('');
  const { chosen: mapStyle, active: activeStyle, traffic } = useMapState();
  const [mapTypeOpen, setMapTypeOpen] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [areaHeight, setAreaHeight] = useState(0);
  const cameraRef = useRef(null);
  const lastCenteredRef = useRef(null);

  const list = useMemo(() => {
    const lower = keyword.toLowerCase();
    return Object.values(devices)
      .filter((d) => [d.name, d.uniqueId, d.phone, fleetMode != null && ownerNames(d.id)].some((s) => s && s.toLowerCase().includes(lower)))
      .sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, keyword, fleetMode]);
  const counts = useMemo(() => {
    const result = { all: list.length, online: 0, moving: 0, offline: 0, inactive: 0 };
    list.forEach((d) => {
      const state = getState(d, positions[d.id]);
      result[tabOf(state)] += 1;
      if (state === 'moving') result.moving += 1;
    });
    return result;
  }, [list, positions]);
  const filtered =
    tab === 'all'
      ? list
      : list.filter((d) => {
          const state = getState(d, positions[d.id]);
          return tab === 'moving' ? state === 'moving' : tabOf(state) === tab;
        });
  const withPositions = list.filter((d) => positions[d.id]);
  const selected = selectedId ? devices[selectedId] : null;
  const selectedPosition = selectedId ? positions[selectedId] : null;

  const initialViewState = useMemo(() => {
    const first = selectedPosition || (withPositions[0] && positions[withPositions[0].id]);
    return first
      ? { center: [first.longitude, first.latitude], zoom: streetZoom - 0.5 }
      : { center: [69.3451, 30.3753], zoom: 4.5 };
    // only the first render matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // keep the car in the middle of the part of the map that the bottom sheet does not cover
  const pro = look.sheet === 'pro';
  // Pro with a vehicle open: full-screen map (no header, tabs or tab bar), card on top, bar at the bottom
  const proOpen = pro && view === 'map' && Boolean(selected);
  const sheetPad = selected ? (pro ? PRO_BAR_HEIGHT + insets.bottom + 10 : sheetHeight || Math.round(areaHeight * 0.5)) : 0;
  // keep the car below the top card and, when shown, below its details popup
  const padding = {
    top: proOpen ? PRO_TOP_HEIGHT + (calloutOpen ? 210 : 30) : 0,
    right: 0,
    left: 0,
    bottom: sheetPad,
  };

  const zoomUntilRef = useRef(0);

  const centerOn = (position) => {
    if (!position || !cameraRef.current) return;
    // a re-center for the sheet height may follow right away: it must keep this zoom
    zoomUntilRef.current = Date.now() + 1500;
    cameraRef.current.easeTo({
      center: [position.longitude, position.latitude],
      zoom: streetZoom,
      bearing: 0,
      pitch: 0,
      padding,
      duration: 500,
    });
  };

  // follow the selected vehicle as live positions arrive
  useEffect(() => {
    if (view !== 'map' || !selectedPosition || !cameraRef.current) return;
    const key = `${selectedId}:${selectedPosition.latitude}:${selectedPosition.longitude}`;
    if (lastCenteredRef.current === key) return;
    const first = !lastCenteredRef.current?.startsWith(`${selectedId}:`);
    lastCenteredRef.current = key;
    const move = moveInfo(selectedId, selectedPosition.latitude, selectedPosition.longitude);
    if (first) {
      centerOn(selectedPosition);
    } else if (move.jump) {
      // back after the screen was off, or a long way at once: go straight there (a long glide made the
      // map load tiles all along the way and stay empty)
      cameraRef.current.easeTo({ center: [selectedPosition.longitude, selectedPosition.latitude], bearing: 0, padding, duration: 0 });
    } else {
      // glide with the car: same duration and linear speed as the car's own smooth movement
      cameraRef.current.easeTo({
        center: [selectedPosition.longitude, selectedPosition.latitude],
        bearing: 0,
        padding,
        duration: move.duration,
        easing: 'linear',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, selectedPosition, view]);

  // another account (switching customers): the first fix of its vehicle centres the map again
  useEffect(() => {
    lastCenteredRef.current = null;
  }, [user?.id]);

  // a vehicle without any location yet (new tracker, no GPS yet): show it at 0,0 in the open sea, like
  // other tracking apps, instead of leaving the map on another vehicle's place
  useEffect(() => {
    if (view !== 'map' || !selected || selectedPosition || !cameraRef.current) return;
    lastCenteredRef.current = `${selectedId}:none`;
    cameraRef.current.easeTo({ center: [0, 0], zoom: 3, bearing: 0, padding, duration: 500 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, Boolean(selectedPosition), view]);

  // the sheet's real height is known after it renders: re-center for it
  useEffect(() => {
    if (view !== 'map' || !selectedPosition || !cameraRef.current || !sheetHeight) return;
    cameraRef.current.easeTo({
      center: [selectedPosition.longitude, selectedPosition.latitude],
      ...(Date.now() < zoomUntilRef.current ? { zoom: streetZoom } : {}),
      bearing: 0,
      padding,
      duration: 400,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetHeight]);

  // Pro: hide the tab bar while a vehicle is open (the five buttons take its place)
  useEffect(() => {
    navigation.setOptions({
      tabBarStyle: proOpen ? { display: 'none' } : { backgroundColor: colors.card, borderTopColor: colors.border },
    });
  }, [navigation, proOpen]);

  // a new layout chosen in Layout & theme: show its home screen (Classic: the map)
  const firstLayout = useRef(true);
  useEffect(() => {
    if (firstLayout.current) {
      firstLayout.current = false;
      return;
    }
    setView('list');
  }, [layout]);

  // Android back on Monitor: close the open vehicle, then back from the map to the list, and on the
  // list "Press again to exit" (a second press within 2 seconds closes the app)
  const lastBackRef = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        if (selectedId) {
          setSelectedId(null);
          return true;
        }
        if (view === 'map') {
          setView('list');
          return true;
        }
        const now = Date.now();
        if (now - lastBackRef.current < 2000) {
          BackHandler.exitApp();
          return true;
        }
        lastBackRef.current = now;
        if (Platform.OS === 'android') ToastAndroid.show('Press again to exit', ToastAndroid.SHORT);
        return true;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => subscription.remove();
    }, [selectedId, view, setSelectedId]),
  );

  // a vehicle chosen elsewhere (alert banner, overview) opens on the map
  useEffect(() => {
    if (selectedId) setView('map');
  }, [selectedId]);

  const openVehicle = (id) => {
    // Pro: tapping the open vehicle's car shows / hides its details popup
    if (pro && id === selectedId && view === 'map') {
      setCalloutOpen((open) => !open);
      return;
    }
    setCalloutOpen(true);
    // same vehicle tapped again while the map is showing: nothing changes state, so zoom here
    if (id === selectedId && view === 'map') centerOn(positions[id]);
    if (id !== selectedId) setSheetHeight(0);
    setSelectedId(id);
    lastCenteredRef.current = null;
    setView('map');
  };

  // home layouts with the map in a window (Dashboard, Split): center / fit inside that window
  const focusIn = (id, pad) => {
    const position = positions[id];
    setFocusId(id);
    if (position) {
      cameraRef.current?.easeTo({ center: [position.longitude, position.latitude], zoom: streetZoom, bearing: 0, padding: pad, duration: 500 });
    }
  };
  const fitIn = (pad) => {
    const coordinates = withPositions.map((d) => positions[d.id]);
    if (coordinates.length === 1) {
      cameraRef.current?.easeTo({ center: [coordinates[0].longitude, coordinates[0].latitude], zoom: 14, bearing: 0, padding: pad, duration: 500 });
    } else if (coordinates.length > 1) {
      const lngs = coordinates.map((p) => p.longitude);
      const lats = coordinates.map((p) => p.latitude);
      cameraRef.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], { padding: pad, bearing: 0, duration: 600 });
    }
  };

  const switchVehicle = (step) => {
    const ids = withPositions.map((d) => d.id);
    if (ids.length < 2) return;
    const index = ids.indexOf(selectedId);
    openVehicle(ids[(index + step + ids.length) % ids.length]);
  };

  const fitAll = () => {
    const coordinates = withPositions.map((d) => positions[d.id]);
    if (coordinates.length === 1) centerOn(coordinates[0]);
    else if (coordinates.length > 1) {
      const lngs = coordinates.map((p) => p.longitude);
      const lats = coordinates.map((p) => p.latitude);
      cameraRef.current?.fitBounds(
        [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
        { padding: { top: 80, right: 80, bottom: sheetPad + 80, left: 80 }, bearing: 0, duration: 600 },
      );
    }
  };

  const noLocation = Boolean(selected) && !selectedPosition;
  const placeholder = noLocation
    ? [{ id: selected.id, latitude: 0, longitude: 0, course: 0, state: 'inactive', icon: vehicleIcon(selected, 'inactive').key, opacity: 1 }]
    : [];
  const cars = withPositions.map((device) => {
    const position = positions[device.id];
    return {
      id: device.id,
      name: device.name,
      latitude: position.latitude,
      longitude: position.longitude,
      course: position.course,
      speed: position.speed,
      state: getState(device, position),
      icon: vehicleIcon(device, getState(device, position)).key,
      opacity: vehicleIcon(device, getState(device, position)).opacity,
    };
  });

  const toggleSatellite = () => {
    const current = findStyle(mapStyle);
    const google = current.group === 'Google';
    if (current.satellite) chooseMapStyle(google ? 'googleRoad' : 'freeStreets');
    else chooseMapStyle(google ? 'googleHybrid' : 'freeSatellite');
  };

  // one vehicle in the list: icon with speed / time in this state under it, name, IMEI, since when,
  // for how long and the km of the current drive; the state in its colour on the right
  const renderRow = ({ item }) => {
    const position = positions[item.id];
    const info = stateInfo(item, position);
    const { state } = info;
    const acc = position?.attributes?.ignition;
    return (
      <Pressable
        style={[styles.card, selectedId === item.id && styles.cardSelected]}
        onPress={() => openVehicle(item.id)}
        android_ripple={{ color: colors.border }}
      >
        <View style={styles.avatarBox}>
          {/* engine ON (and online): a full green ring round the vehicle; back to normal when it is off */}
          <View style={[styles.avatar, { backgroundColor: `${colors[state]}1F` }, acc && state !== 'offline' && styles.avatarOn]}>
            <Image source={vehicleIcon(item, state).image} style={{ width: 38, height: 38 }} />
          </View>
          {info.badge ? (
            <Text style={[styles.badge, { color: colors[state], borderColor: colors[state] }]} numberOfLines={1}>
              {info.badge}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.cardTop}>
            <Text style={styles.cardName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.stateText, { color: colors[state] }]}>{info.label}</Text>
          </View>
          <Text style={styles.cardSub} numberOfLines={1}>
            {item.uniqueId}
            {acc !== undefined && state !== 'inactive' ? ` • ACC ${acc ? 'ON' : 'OFF'}` : ''}
          </Text>
          {fleetMode != null && ownerNames(item.id) ? (
            <Text style={styles.owner} numberOfLines={1}>{ownerNames(item.id)}</Text>
          ) : null}
          {info.details.length > 0 && (
            <View style={styles.details}>
              {info.details.map((d) => (
                <View key={d.icon} style={styles.detail}>
                  <MaterialIcons name={d.icon} size={14} color={colors.muted} />
                  <Text style={styles.detailText} numberOfLines={1}>{d.text}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {look.header && !proOpen ? (
      <>
      <View style={styles.header}>
        <Image source={require('../../../assets/icon.png')} style={styles.headerIcon} />
        {canSwitch ? (
          <Pressable style={styles.headerSwitch} onPress={() => setPickerOpen(true)} hitSlop={8}>
            <Text style={[styles.headerTitle, homeUser && { color: colors.amber }]} numberOfLines={1}>{user?.name}</Text>
            <MaterialIcons name="arrow-drop-down" size={26} color={homeUser ? colors.amber : colors.headerText} />
          </Pressable>
        ) : (
          <Text style={styles.headerTitle}>{user?.name}</Text>
        )}
        <Pressable style={styles.headerAction} onPress={() => router.push('/appearance')} hitSlop={10}>
          <MaterialIcons name="dashboard-customize" size={24} color={colors.headerText} />
        </Pressable>
      </View>
      <View style={styles.segment}>
        {['list', 'map'].map((key) => (
          <Pressable key={key} style={styles.segmentItem} onPress={() => setView(key)}>
            <Text style={[styles.segmentText, view === key && styles.segmentActive]}>
              {key === 'map' ? 'Map' : homeLabel[layout]}
            </Text>
            {view === key && <View style={styles.segmentBar} />}
          </Pressable>
        ))}
      </View>
      </>
      ) : null}

      <View style={{ flex: 1 }} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
        <View style={StyleSheet.absoluteFill}>
          <TrackMap
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            initialViewState={initialViewState}
            cars={[...cars, ...placeholder]}
            trail={selectedId ? trails[selectedId] : null}
            trailCarId={selectedId}
            showTrail={Boolean(user?.attributes?.['xm.liveTrail'])}
            trailColor={user?.attributes?.['xm.liveTrailColor'] || '#22C55E'}
            onCarPress={openVehicle}
            labels={showNames ? new Set(withPositions.map((d) => d.id)) : selectedId != null ? new Set([selectedId]) : null}
            callout={
              proOpen && calloutOpen
                ? { carId: selectedId, key: `${selectedPosition?.id}-${selectedPosition?.fixTime}`, content: <ProCallout device={selected} position={selectedPosition} onClose={() => setCalloutOpen(false)} /> }
                : null
            }
          />
          {noLocation && view === 'map' && (
            <View pointerEvents="none" style={[styles.noLocation, { top: proOpen ? PRO_TOP_HEIGHT + 20 : 70 }]}>
              <MaterialIcons name="location-off" size={18} color="#FFF" />
              <Text style={styles.noLocationText}>{`${selected.name}: no location yet. It shows here (0,0) until the tracker sends its first GPS position.`}</Text>
            </View>
          )}
          {!(view === 'list' && (layout === 'dashboard' || layout === 'split')) && (
          <MapButtons
            onRefresh={() => refresh().catch(() => {})}
            onMapType={() => setMapTypeOpen(true)}
            satellite={findStyle(activeStyle).satellite}
            onSatellite={toggleSatellite}
            onPrevious={() => switchVehicle(-1)}
            onNext={() => switchVehicle(1)}
            canSwitch={withPositions.length > 1}
            onFitAll={fitAll}
            onCenter={() => centerOn(selectedPosition || positions[withPositions[0]?.id])}
            traffic={traffic}
            onTraffic={() => setTraffic(!traffic)}
            names={showNames}
            onNames={() => setShowNames(!showNames)}
            variant={look.buttons}
            onList={() => setView('list')}
            top={proOpen ? PRO_TOP_HEIGHT + 20 : undefined}
          />
          )}
          {/* road alerts: police check / camera reports (everyone), "Camera here" (administrator) */}
          {view === 'map' && LOCATION_FEATURES && (
            <RoadMapButtons
              admin={isAdmin(user)}
              top={proOpen ? PRO_TOP_HEIGHT + 20 : ROAD_BUTTONS_TOP[look.buttons] ?? 14}
            />
          )}
          {layout === 'fullmap' && view === 'map' && (
            <View style={styles.floatTop} pointerEvents="box-none">
              <View style={styles.floatPill}>
                <Image source={require('../../../assets/icon.png')} style={{ width: 24, height: 24, borderRadius: 6 }} />
                <Text style={styles.floatTitle} numberOfLines={1}>{user?.name}</Text>
                <Text style={styles.floatCount}>{`${counts.online}/${counts.all} online`}</Text>
                <Pressable onPress={() => router.push('/appearance')} hitSlop={10}>
                  <MaterialIcons name="dashboard-customize" size={22} color={colors.teal} />
                </Pressable>
              </View>
            </View>
          )}
          {proOpen && (
            <>
              <ProTopCard
                device={selected}
                position={selectedPosition}
                onBack={() => {
                  setSelectedId(null);
                  setView('list');
                }}
              />
              <ProActionBar device={selected} onTrack={() => centerOn(selectedPosition)} bottomInset={insets.bottom} />
            </>
          )}
          {selected && view === 'map' && look.sheet !== 'pro' && (
            <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
              <VehicleSheet
                device={selected}
                position={selectedPosition}
                onClose={() => setSelectedId(null)}
                onHeight={setSheetHeight}
                variant={look.sheet}
                bottomOffset={layout === 'fullmap' ? BAR_SPACE : 0}
              />
            </View>
          )}
        </View>

        {view === 'list' && layout === 'dashboard' && (
          <DashboardHome list={list} positions={positions} onOpen={openVehicle} onFit={fitIn} />
        )}
        {view === 'list' && layout === 'split' && (
          <SplitHome list={list} positions={positions} onOpen={openVehicle} onFocus={focusIn} onFit={fitIn} focusId={focusId} />
        )}
        {view === 'list' && layout === 'simple' && (
          <SimpleHome list={list} positions={positions} onOpen={openVehicle} refresh={refresh} />
        )}
        {view === 'list' && (layout === 'classic' || layout === 'list' || layout === 'fullmap' || layout === 'pro') && (
          <View style={[StyleSheet.absoluteFill, styles.listLayer]}>
            {layout === 'fullmap' && (
              <View style={styles.listHeader}>
                <Pressable onPress={() => setView('map')} hitSlop={10}>
                  <MaterialIcons name="arrow-back" size={24} color={colors.text} />
                </Pressable>
                <Text style={styles.listHeaderText}>Vehicles</Text>
              </View>
            )}
            <View style={styles.search}>
              <MaterialIcons name="search" size={22} color={colors.muted} />
              <TextInput
                style={styles.searchInput}
                placeholder={fleetMode != null ? 'IMEI / Name / SIM / Customer' : 'IMEI / Device Name / SIM No.'}
                value={keyword}
                onChangeText={setKeyword}
              />
              {canSwitch && (
                // dealer: one tap lists every customer's vehicles here too (tap again: only mine);
                // inside a customer's account it opens the account switcher
                <Pressable
                  onPress={() => (homeUser ? setPickerOpen(true) : setFleetMode(fleetMode === 'all' ? null : 'all'))}
                  hitSlop={8}
                  style={[styles.treeButton, fleetMode === 'all' && styles.treeButtonOn]}
                >
                  <MaterialIcons name="account-tree" size={22} color={fleetMode === 'all' ? '#FFF' : fleetMode != null ? '#7C3AED' : colors.muted} />
                </Pressable>
              )}
            </View>
            {modeTitle && (
              <Pressable style={styles.modeBar} onPress={() => setPickerOpen(true)}>
                <MaterialIcons name="groups" size={18} color="#7C3AED" />
                <Text style={styles.modeText} numberOfLines={1}>{`Showing: ${modeTitle}`}</Text>
                <Pressable onPress={() => setFleetMode(null)} hitSlop={10}>
                  <MaterialIcons name="close" size={18} color="#7C3AED" />
                </Pressable>
              </Pressable>
            )}
            <View style={styles.tabs}>
              {tabs.map((item) => (
                <Pressable
                  key={item.key}
                  style={[styles.tab, tab === item.key && styles.tabActive]}
                  onPress={() => setTab(item.key)}
                >
                  <Text style={[styles.tabText, tab === item.key && { color: '#FFF' }]}>
                    {`${item.label}(${counts[item.key]})`}
                  </Text>
                </Pressable>
              ))}
            </View>
            <PullToRefresh
              onRefresh={refresh}
              summary={`Online ${counts.online}  •  Offline ${counts.offline + counts.inactive}`}
            >
              {(onScroll) => (
                <FlatList
                  data={filtered}
                  keyExtractor={(item) => String(item.id)}
                  renderItem={renderRow}
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                  overScrollMode="never"
                  contentContainerStyle={{ paddingBottom: 24 }}
                  ListEmptyComponent={
                    !loaded ? (
                      // vehicles are still loading: no "Add your first tracker" flash
                      <ActivityIndicator style={{ marginTop: 40 }} color={colors.teal} size="large" />
                    ) : Object.keys(devices).length === 0 ? (
                      // a new account: dealers add a tracker, customers wait for their dealer
                      <View style={styles.welcome}>
                        <MaterialIcons name={isManager(user) ? 'add-circle-outline' : 'directions-car'} size={44} color={colors.teal} />
                        <Text style={styles.welcomeTitle}>{isManager(user) ? 'Add your first tracker' : 'No vehicle yet'}</Text>
                        <Text style={styles.welcomeText}>
                          {isManager(user)
                            ? 'Add a tracker with its IMEI, then give it to a customer.'
                            : 'Your dealer adds your vehicle to this account. It shows here as soon as it is added.'}
                        </Text>
                        {isManager(user) && (
                          <Pressable style={styles.welcomeButton} onPress={() => router.push('/devices?add=1')}>
                            <Text style={styles.welcomeButtonText}>Add a tracker</Text>
                          </Pressable>
                        )}
                      </View>
                    ) : (
                      <Text style={styles.empty}>No devices found</Text>
                    )
                  }
                />
              )}
            </PullToRefresh>
          </View>
        )}
      </View>

      <Modal visible={mapTypeOpen} transparent animationType="fade" onRequestClose={() => setMapTypeOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMapTypeOpen(false)}>
          <View style={styles.menu}>
            {mapStyles.map((item, index) => (
              <View key={item.id}>
                {(index === 0 || mapStyles[index - 1].group !== item.group) && (
                  <Text style={styles.menuGroup}>{item.group === 'Google' ? 'Google maps' : 'Free maps'}</Text>
                )}
                <Pressable
                  style={styles.menuItem}
                  onPress={() => {
                    chooseMapStyle(item.id);
                    setMapTypeOpen(false);
                  }}
                >
                  <MaterialIcons
                    name={mapStyle === item.id ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={colors.teal}
                  />
                  <Text style={styles.menuText}>{item.label}</Text>
                  {mapStyle === item.id && activeStyle !== item.id && (
                    <Text style={styles.menuBadge}>not loading</Text>
                  )}
                </Pressable>
              </View>
            ))}
          </View>
        </Pressable>
      </Modal>
      <CustomerPicker visible={pickerOpen} onClose={() => setPickerOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.card },
  header: { alignItems: 'center', justifyContent: 'center', paddingVertical: 10, backgroundColor: colors.header },
  headerAction: { position: 'absolute', right: 16 },
  headerIcon: { position: 'absolute', left: 16, width: 28, height: 28, borderRadius: 7 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.headerText },
  headerSwitch: { flexDirection: 'row', alignItems: 'center', maxWidth: '62%' },
  segment: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  segmentText: { fontSize: 16, color: colors.muted, fontWeight: '600' },
  segmentActive: { color: colors.teal },
  segmentBar: { position: 'absolute', bottom: 0, width: '60%', height: 3, borderRadius: 2, backgroundColor: colors.teal },
  floatTop: { position: 'absolute', top: 10, left: 12, right: 12, alignItems: 'center' },
  floatPill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 12, paddingVertical: 8, elevation: 6, maxWidth: '100%' },
  floatTitle: { fontSize: 15, fontWeight: '800', color: colors.text, flexShrink: 1 },
  floatCount: { fontSize: 12, fontWeight: '700', color: colors.moving },
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  listHeaderText: { fontSize: 18, fontWeight: '800', color: colors.text },
  listLayer: { backgroundColor: colors.background, zIndex: 20, elevation: 30 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    marginBottom: 6,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: colors.card,
    elevation: 2,
  },
  searchInput: { flex: 1, paddingVertical: 10, paddingHorizontal: 8, fontSize: 15, color: colors.text },
  tabs: { flexDirection: 'row', paddingHorizontal: 10, paddingBottom: 6, gap: 6 },
  tab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18 },
  tabActive: { backgroundColor: colors.teal, elevation: 3 },
  tabText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 12,
    marginVertical: 5,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.card,
    elevation: 2,
  },
  cardSelected: { borderWidth: 2, borderColor: colors.teal },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avatarBox: { alignItems: 'center', width: 66 },
  owner: { fontSize: 12, color: '#94A3B8', fontWeight: '500', marginTop: 1 },
  treeButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  treeButtonOn: { backgroundColor: '#7C3AED' },
  modeBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12, marginBottom: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: '#7C3AED14' },
  modeText: { flex: 1, color: '#7C3AED', fontWeight: '700', fontSize: 13 },
  noLocation: { position: 'absolute', left: 70, right: 70, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#0F172ADD', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  noLocationText: { flex: 1, color: '#FFF', fontSize: 12.5, fontWeight: '600' },
  badge: { marginTop: 4, fontSize: 11, fontWeight: '700', borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, minWidth: 58, textAlign: 'center', overflow: 'hidden' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stateText: { marginLeft: 'auto', fontSize: 13, fontWeight: '800' },
  details: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 5 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  detailText: { fontSize: 12.5, color: colors.text, fontWeight: '600' },
  welcome: { alignItems: 'center', padding: 28, margin: 12, backgroundColor: colors.card, borderRadius: 20 },
  welcomeTitle: { fontSize: 19, fontWeight: '800', color: colors.text, marginTop: 8 },
  welcomeText: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 6 },
  welcomeButton: { marginTop: 14, backgroundColor: colors.teal, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 12 },
  welcomeButtonText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  avatarOn: { borderWidth: 3, borderColor: '#16A34A', backgroundColor: '#16A34A1F' },
  cardName: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  cardSub: { fontSize: 13, color: colors.muted, marginTop: 2, fontWeight: '500' },
  statePill: { fontSize: 13, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden' },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'center', padding: 40 },
  menu: { backgroundColor: colors.card, borderRadius: 16, paddingVertical: 8 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
  menuText: { fontSize: 16, color: colors.text, fontWeight: '500', flex: 1 },
  menuGroup: { fontSize: 12, fontWeight: '700', color: colors.muted, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 2, textTransform: 'uppercase' },
  menuBadge: { fontSize: 11, fontWeight: '700', color: colors.offline },
});
