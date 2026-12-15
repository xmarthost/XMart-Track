import { forwardRef, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, GeoJSONSource, Images, Layer, Map, RasterSource, ViewAnnotation } from '@maplibre/maplibre-react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { carImages } from '../state/status';
import { vehicleImages } from './vehicleIcons';
import { logInfo, logWarn } from '../state/log';
import { TRAFFIC_OPACITY, buildStyle, trafficTiles } from './mapStyles';
import { dismissMapNotice, initMapStyle, useMapState } from './mapState';
import { trimLineToCar, useMatchedTrail } from './roadMatch';
import { useSmoothCars } from './smoothMotion';
import { cutUnderBridges, useBridges } from './bridges';

const carIcons = {
  ...vehicleImages,
  'car-moving': carImages.moving,
  'car-static': carImages.static,
  'car-offline': carImages.offline,
  'car-inactive': carImages.inactive,
};

// cars: [{ id, latitude, longitude, course, state }]
export const carsGeoJSON = (cars) => ({
  type: 'FeatureCollection',
  features: cars.map((car) => ({
    type: 'Feature',
    id: car.id,
    properties: { id: car.id, icon: car.icon || `car-${car.state}`, opacity: car.opacity ?? 1, course: car.course || 0 },
    geometry: { type: 'Point', coordinates: [car.longitude, car.latitude] },
  })),
});

const ICON_SCALE = ['case', ['==', ['slice', ['get', 'icon'], 0, 4], 'car-'], 1, 0.5];

const emptyCollection = { type: 'FeatureCollection', features: [] };

export const lineGeoJSON = (points) => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates: points.map((p) => [p.longitude, p.latitude]) },
});


// Map drawn by MapLibre with Google or free raster tiles, car markers and an optional green trail.
const TrackMap = forwardRef(function TrackMap(
  { style, initialViewState, cars = [], trail, roadLine: givenLine, trailCarId, showTrail = true, trailColor = '#4ADE80', marks = [], smooth = true, callout, labels, onCarPress, onPress, onRegionChange, children },
  cameraRef,
) {
  const { active, tiles, notice, traffic, trafficStamp } = useMapState();
  const renderedRef = useRef(false);
  // cars glide between fixes; the green line follows the roads and ends under the moving car
  // (playback matches the line itself and passes it in as roadLine)
  const matchedLine = useMatchedTrail(givenLine ? null : trail);
  const roadLine = givenLine || matchedLine;
  // the followed car drives along the road line between fixes (bends, U-turns, roundabouts)
  const smoothCars = useSmoothCars(cars, smooth, trailCarId != null ? { [trailCarId]: roadLine } : null);
  const trailCar = trailCarId != null ? smoothCars.find((c) => c.id === trailCarId) : null;
  const line = trailCar && roadLine.length > 1 ? trimLineToCar(roadLine, [trailCar.longitude, trailCar.latitude]) : roadLine;
  // where the car passed under a flyover the line is cut, so it does not run across the bridge
  const bridges = useBridges(roadLine);
  const pieces = line.length > 1 ? cutUnderBridges(line, bridges) : [];
  const lastFailRef = useRef(0);

  useEffect(() => {
    initMapStyle();
  }, []);

  useEffect(() => {
    renderedRef.current = false;
  }, [active]);

  return (
    <View style={style}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={buildStyle(active, tiles)}
        androidView="texture"
        logo={false}
        compass={false}
        attribution
        attributionPosition={{ bottom: 6, left: 6 }}
        // north-up like tracking apps: map labels would turn upside down when rotated
        touchRotate={false}
        touchPitch={false}
        onPress={onPress}
        onRegionIsChanging={onRegionChange}
        onRegionDidChange={onRegionChange}
        onWillStartLoadingMap={() => logInfo('map', `loading ${active}`)}
        onDidFinishLoadingStyle={() => logInfo('map', `style ready ${active}`)}
        onDidFinishLoadingMap={() => logInfo('map', `map loaded ${active}`)}
        onDidFinishRenderingMapFully={() => {
          if (!renderedRef.current) {
            renderedRef.current = true;
            logInfo('map', `tiles rendered ${active}`);
          }
        }}
        onDidFailLoadingMap={(event) => {
          // usually one tile failing during a short network drop while zooming; MapLibre retries
          // it, so the Google map is kept (switching here made the map jump to a free layer)
          const now = Date.now();
          if (now - lastFailRef.current > 10000) {
            lastFailRef.current = now;
            logWarn('map', `tile/load error on ${active}`, event?.nativeEvent || '');
          }
        }}
      >
        <Camera ref={cameraRef} initialViewState={initialViewState} />
        <Images images={carIcons} />
        {/* live traffic: thin, light layer under the green trail and the cars */}
        {traffic && (
          <RasterSource key={`traffic-${trafficStamp}`} id="traffic" tiles={trafficTiles(trafficStamp)} tileSize={256} maxzoom={20}>
            <Layer id="traffic-layer" type="raster" paint={{ 'raster-opacity': TRAFFIC_OPACITY, 'raster-fade-duration': 0 }} />
          </RasterSource>
        )}
        {/* always mounted before the cars so the line stays under the car icons */}
        <GeoJSONSource
          id="trail"
          data={showTrail && pieces.length ? { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: pieces } } : emptyCollection}
        >
          <Layer
            id="trail-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': trailColor, 'line-opacity': 0.85, 'line-width': 4 }}
          />
        </GeoJSONSource>
        <GeoJSONSource
          id="cars"
          data={carsGeoJSON(smoothCars)}
          onPress={(event) => {
            const id = event.nativeEvent.features?.[0]?.properties?.id;
            if (id != null) onCarPress?.(Number(id));
          }}
          hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
        >
          <Layer
            id="cars-icon"
            type="symbol"
            layout={{
              'icon-image': ['get', 'icon'],
              // smaller cars when zoomed out over a city or country
              // vehicle icons are 96 px (the old car icons 48 px)
              // zoom must stay the top-level input; old 48 px car icons x1, 96 px vehicle icons x0.5
              'icon-size': ['interpolate', ['linear'], ['zoom'],
                4, ['*', 0.45, ICON_SCALE],
                10, ['*', 0.7, ICON_SCALE],
                14, ['*', 0.9, ICON_SCALE],
                16, ['*', 1, ICON_SCALE]],
              'icon-rotate': ['get', 'course'],
              'icon-rotation-alignment': 'map',
              'icon-allow-overlap': true,
              'icon-ignore-placement': true,
            }}
            paint={{ 'icon-opacity': ['get', 'opacity'] }}
          />
        </GeoJSONSource>
        {/* playback: small numbered pins where the vehicle parked (like WanWay); the chosen one shows how long */}
        {marks.map((m) => (
          <ViewAnnotation key={m.id} id={`mark-${m.id}`} lngLat={[m.longitude, m.latitude]} anchor="bottom">
            <Pressable onPress={m.onPress} style={styles.markBox} hitSlop={8}>
              {m.label ? <Text style={styles.markLabel}>{m.label}</Text> : null}
              <View style={[styles.mark, { backgroundColor: m.color || '#1E4E8C' }]}>
                <Text style={styles.markText}>{m.text || 'P'}</Text>
              </View>
              <View style={[styles.markTip, { borderTopColor: m.color || '#1E4E8C' }]} />
            </Pressable>
          </ViewAnnotation>
        ))}
        {/* small name tags above the cars (the chosen car, or all with the Names button), like WanWay */}
        {labels?.size
          ? smoothCars
              .filter((c) => labels.has(c.id) && c.name && !(callout && callout.carId === c.id))
              .slice(0, 300)
              .map((c) => (
                <ViewAnnotation key={`label-${c.id}`} id={`label-${c.id}`} lngLat={[c.longitude, c.latitude]} anchor="bottom" offset={[0, -18]}>
                  <View pointerEvents="none" style={styles.carLabel}>
                    <Text style={styles.carLabelText} numberOfLines={1}>{c.name}</Text>
                  </View>
                </ViewAnnotation>
              ))
          : null}
        {/* a details popup that sits on a car (Pro layout); it follows the smoothly moving car */}
        {callout && (() => {
          const car = smoothCars.find((c) => c.id === callout.carId);
          return car ? (
            // keyed by the newest fix: the native popup is drawn again so speed and the rest stay live
            <ViewAnnotation key={callout.key} id="car-callout" lngLat={[car.longitude, car.latitude]} anchor="bottom" offset={[0, -26]}>
              {callout.content}
            </ViewAnnotation>
          ) : null;
        })()}
        {children}
      </Map>
      {notice && (
        <Pressable style={styles.notice} onPress={dismissMapNotice}>
          <MaterialIcons name="info-outline" size={18} color="#FFF" />
          <Text style={styles.noticeText}>{notice}</Text>
          <MaterialIcons name="close" size={16} color="#FFF" />
        </Pressable>
      )}
    </View>
  );
});

export default TrackMap;

const styles = StyleSheet.create({
  markBox: { alignItems: 'center' },
  mark: { minWidth: 20, height: 20, paddingHorizontal: 3, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFF', elevation: 3 },
  markText: { color: '#FFF', fontWeight: '800', fontSize: 11 },
  markTip: { width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 5, borderLeftColor: 'transparent', borderRightColor: 'transparent', marginTop: -1 },
  markLabel: { backgroundColor: '#FFFFFFEE', color: '#1E293B', fontSize: 10, fontWeight: '700', paddingHorizontal: 4, borderRadius: 4, marginBottom: 2, overflow: 'hidden' },
  carLabel: { backgroundColor: '#FFFFFFF2', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1.5, borderWidth: 1, borderColor: '#CBD5E1', elevation: 2, maxWidth: 140 },
  carLabelText: { color: '#0F172A', fontSize: 11, fontWeight: '700' },
  notice: {
    position: 'absolute',
    bottom: 34,
    alignSelf: 'center',
    maxWidth: '86%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(15,23,42,0.82)',
  },
  noticeText: { color: '#FFF', fontSize: 13, fontWeight: '600', flexShrink: 1 },
});
