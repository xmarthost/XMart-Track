import { useEffect } from 'react';
import { map } from '../map/core/MapView';
import useMapLayer from '../map/core/useMapLayer';
import { findFonts, toMapCoordinates } from '../map/core/mapUtil';

// route colour by speed (km/h): blue slow ... red above 120
export const SPEED_STEPS = [
  { upTo: 20, color: '#3B82F6', label: '0' },
  { upTo: 40, color: '#06B6D4', label: '20' },
  { upTo: 60, color: '#22C55E', label: '40' },
  { upTo: 80, color: '#EAB308', label: '60' },
  { upTo: 100, color: '#F97316', label: '80' },
  { upTo: 120, color: '#EF4444', label: '100' },
  { upTo: Infinity, color: '#991B1B', label: '120+' },
];

export const speedColor = (kmh) => SPEED_STEPS.find((s) => kmh < s.upTo).color;

export const SpeedRoute = ({ positions, upTo }) => {
  // consecutive points of the same colour are one line (fewer features, smoother joins)
  const features = [];
  let current = null;
  positions.forEach((p, i) => {
    if (i === 0) return;
    const prev = positions[i - 1];
    const color = speedColor((p.speed || 0) * 1.852);
    const a = toMapCoordinates(prev.longitude, prev.latitude);
    const b = toMapCoordinates(p.longitude, p.latitude);
    if (current && current.properties.color === color) {
      current.geometry.coordinates.push(b);
    } else {
      current = {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: [a, b] },
        properties: { color },
      };
      features.push(current);
    }
  });

  // the part already played is drawn darker on top
  const played = positions
    .slice(0, Math.max(0, upTo + 1))
    .map((p) => toMapCoordinates(p.longitude, p.latitude));

  useMapLayer({
    layers: [
      {
        type: 'line',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.9 },
        key: 'casing',
      },
      {
        type: 'line',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 5 },
      },
    ],
    layersDeps: [],
    data: { type: 'FeatureCollection', features },
    dataDeps: [positions],
  });

  useMapLayer({
    layers: [
      {
        type: 'line',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#0f172a',
          'line-width': 2,
          'line-opacity': 0.55,
          'line-dasharray': [2, 1.5],
        },
      },
    ],
    layersDeps: [],
    data: {
      type: 'FeatureCollection',
      features:
        played.length > 1
          ? [
              {
                type: 'Feature',
                geometry: { type: 'LineString', coordinates: played },
                properties: {},
              },
            ]
          : [],
    },
    dataDeps: [positions, upTo],
  });
  return null;
};

// numbered red pins where the vehicle was parked, green start and red end flags
export const StopPins = ({ stops, start, end, onClick }) => {
  const features = stops.map((stop, i) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: toMapCoordinates(stop.longitude, stop.latitude) },
    properties: { index: i, label: String(i + 1), kind: 'stop' },
  }));
  if (start) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: toMapCoordinates(start.longitude, start.latitude) },
      properties: { index: -1, label: 'S', kind: 'start' },
    });
  }
  if (end) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: toMapCoordinates(end.longitude, end.latitude) },
      properties: { index: -2, label: 'E', kind: 'end' },
    });
  }

  const id = useMapLayer({
    layers: [
      {
        type: 'circle',
        paint: {
          'circle-radius': 11,
          'circle-color': [
            'match',
            ['get', 'kind'],
            'start',
            '#16A34A',
            'end',
            '#0F172A',
            '#DC2626',
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.5,
        },
      },
      {
        key: 'label',
        type: 'symbol',
        layout: {
          'text-field': ['get', 'label'],
          'text-font': findFonts(map),
          'text-size': 11,
          'text-allow-overlap': true,
          'icon-allow-overlap': true,
        },
        paint: { 'text-color': '#ffffff' },
      },
    ],
    layersDeps: [],
    data: { type: 'FeatureCollection', features },
    dataDeps: [stops, start, end],
  });

  useEffect(() => {
    const listener = (event) => {
      const feature = event.features?.[0];
      if (feature && onClick) onClick(feature.properties.index);
    };
    const enter = () => (map.getCanvas().style.cursor = 'pointer');
    const leave = () => (map.getCanvas().style.cursor = '');
    map.on('click', id, listener);
    map.on('mouseenter', id, enter);
    map.on('mouseleave', id, leave);
    return () => {
      map.off('click', id, listener);
      map.off('mouseenter', id, enter);
      map.off('mouseleave', id, leave);
    };
  }, [id, onClick]);

  return null;
};
