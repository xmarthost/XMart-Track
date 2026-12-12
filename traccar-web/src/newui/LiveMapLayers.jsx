import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { map } from '../map/core/MapView';
import MapMarkers from '../map/MapMarkers';
import useMapLayer from '../map/core/useMapLayer';
import { toMapCoordinates } from '../map/core/mapUtil';
import { devicesActions } from '../store';
import { iconState, liveStatus } from './liveState';
import { vehicleImageKey, vehicleTypeOf } from './vehicleTypes';
import { kmh } from './format';

// vehicles on the map: the vehicle-type icon in its state colour, turned with the direction;
// moving vehicles show their speed next to the name
export const LiveMarkers = ({ positions, labels, cluster }) => {
  const dispatch = useDispatch();
  const devices = useSelector((state) => state.devices.items);
  const selectedId = useSelector((state) => state.devices.selectedId);

  const markers = positions
    .filter((p) => devices[p.deviceId])
    .map((p) => {
      const device = devices[p.deviceId];
      const status = liveStatus(device, p);
      return {
        id: p.id,
        deviceId: p.deviceId,
        latitude: p.latitude,
        longitude: p.longitude,
        image: vehicleImageKey(vehicleTypeOf(device), iconState(status)),
        title: status === 'moving' ? `${device.name} (${kmh(p.speed)} km/h)` : device.name,
        rotation: p.course,
        rotate: true,
      };
    });

  const onClick = useCallback(
    ({ deviceId }) => dispatch(devicesActions.selectId(deviceId)),
    [dispatch],
  );

  return (
    <>
      <MapMarkers
        markers={markers.filter((m) => m.deviceId !== selectedId)}
        showTitles={labels}
        cluster={cluster}
        onClick={onClick}
      />
      <MapMarkers
        markers={markers.filter((m) => m.deviceId === selectedId)}
        showTitles
        onClick={onClick}
      />
    </>
  );
};

// the selected vehicle's way so far (the live trail), ending at the gliding vehicle
export const LiveTail = ({ deviceId, head, color = '#2563EB' }) => {
  const history = useSelector((state) => (deviceId ? state.session.history[deviceId] : null));
  const coordinates = [...(history || [])];
  if (head && coordinates.length) coordinates.push([head.longitude, head.latitude]);

  useMapLayer({
    layers: [
      {
        type: 'line',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': color, 'line-width': 4, 'line-opacity': 0.85 },
      },
    ],
    layersDeps: [color],
    data: {
      type: 'FeatureCollection',
      features:
        coordinates.length > 1
          ? [
              {
                type: 'Feature',
                geometry: {
                  type: 'LineString',
                  coordinates: coordinates.map(([lon, lat]) => toMapCoordinates(lon, lat)),
                },
                properties: {},
              },
            ]
          : [],
    },
    dataDeps: [history, head?.latitude, head?.longitude],
  });
  return null;
};

// camera: a newly selected vehicle is brought into view; while "follow" is on the map keeps the
// moving vehicle in the middle (dragging the map turns follow off)
export const LiveCamera = ({ position, follow, setFollow }) => {
  const selectTime = useSelector((state) => state.devices.selectTime);
  const selectedId = useSelector((state) => state.devices.selectedId);
  const lastSelect = useRef(null);
  const lastGlide = useRef(null);
  const latest = useRef(position);
  latest.current = position;

  useEffect(() => {
    const onDrag = (event) => {
      if (event.originalEvent) setFollow(false);
    };
    map.on('dragstart', onDrag);
    map.on('wheel', onDrag);
    return () => {
      map.off('dragstart', onDrag);
      map.off('wheel', onDrag);
    };
  }, [setFollow]);

  // a newly chosen vehicle: brought to the middle of the map once the details panel has opened
  // (the map gets smaller), zoomed in to street level
  const hasPosition = Boolean(position);
  useEffect(() => {
    if (!hasPosition) return undefined;
    const key = `${selectedId}:${selectTime}`;
    if (lastSelect.current === key) return undefined;
    lastSelect.current = key;
    lastGlide.current = null;
    const timer = setTimeout(() => {
      const p = latest.current;
      if (!p) return;
      map.resize();
      map.easeTo({
        center: toMapCoordinates(p.longitude, p.latitude),
        zoom: Math.max(map.getZoom(), 16),
        duration: 700,
      });
    }, 80);
    return () => clearTimeout(timer);
  }, [hasPosition, selectedId, selectTime]);

  // follow: when a new fix starts a glide, the map pans to the fix at the same even speed and in the
  // same time, so the vehicle stays in the middle and the map moves smoothly (no jumps every frame)
  useEffect(() => {
    if (!follow || !position) return;
    const target = position.glideKey || `${position.latitude}:${position.longitude}`;
    const key = `${selectedId}:${target}`;
    if (lastGlide.current === key) return;
    const first = lastGlide.current === null;
    lastGlide.current = key;
    if (first) return; // the selection itself already centres the vehicle
    const [lat, lon] = target.split(':').map(Number);
    const duration = position.glideEnd ? Math.max(300, position.glideEnd - Date.now()) : 500;
    map.easeTo({ center: toMapCoordinates(lon, lat), duration, easing: (t) => t });
  }, [position, follow, selectedId]);

  // follow switched on again: back to the vehicle
  useEffect(() => {
    const p = latest.current;
    if (follow && p && lastSelect.current) {
      map.easeTo({ center: toMapCoordinates(p.longitude, p.latitude), duration: 500 });
    }
  }, [follow]);

  return null;
};
