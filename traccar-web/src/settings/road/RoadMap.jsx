import { useEffect, useMemo, useRef, useState } from 'react';
import { Box } from '@mui/material';
import * as maplibregl from 'maplibre-gl';
import turfCircle from '@turf/circle';
import MapView, { map } from '../../map/core/MapView';
import useMapLayer from '../../map/core/useMapLayer';
import { findFonts, fromMapCoordinates, toMapCoordinates } from '../../map/core/mapUtil';
import MapScale from '../../map/MapScale';
import { typeColor } from './roadApi';

const LAHORE = [74.3436, 31.5204];

const valid = (p) =>
  p && Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude));

// Draws road points (colour by type), the selected point, a draft marker and broadcast areas on
// the shared map. Calls onPointClick(point) / onMapClick(lat, lon) / onDragEnd(lat, lon).
const RoadLayers = ({
  points,
  selectedId,
  draft,
  areas,
  onPointClick,
  onMapClick,
  draggableId,
  onDragEnd,
  pickMode,
  fitKey,
  focus,
}) => {
  const [dragPos, setDragPos] = useState(null);
  const handlersRef = useRef({});
  useEffect(() => {
    handlersRef.current = { points, onPointClick, onMapClick, draggableId, onDragEnd, pickMode };
  });

  const data = useMemo(() => {
    const features = [];
    (areas || []).filter(valid).forEach((area) => {
      if (area.radius > 0) {
        const center = toMapCoordinates(Number(area.longitude), Number(area.latitude));
        const polygon = turfCircle(center, area.radius / 1000, { steps: 48 });
        polygon.properties = { color: area.color || typeColor(area.type) };
        features.push(polygon);
      }
    });
    (points || []).filter(valid).forEach((point) => {
      const dragged = dragPos && point.id === draggableId;
      const selected = point.id != null && point.id === selectedId;
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: dragged
            ? dragPos
            : toMapCoordinates(Number(point.longitude), Number(point.latitude)),
        },
        properties: {
          id: point.id,
          color: typeColor(point.type),
          camera: point.type === 'camera',
          important: Boolean(point.important),
          active: point.active !== false,
          selected,
          label: selected ? String(point.id || '') : '',
        },
      });
    });
    if (valid(draft)) {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: toMapCoordinates(Number(draft.longitude), Number(draft.latitude)),
        },
        properties: { color: '#00c853', draft: true, selected: true, label: 'new' },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [points, selectedId, draft, areas, dragPos, draggableId]);

  const id = useMapLayer({
    layers: [
      {
        key: 'area',
        type: 'fill',
        filter: ['==', '$type', 'Polygon'],
        paint: {
          'fill-color': ['get', 'color'],
          'fill-outline-color': ['get', 'color'],
          'fill-opacity': 0.18,
        },
      },
      {
        key: 'points',
        type: 'circle',
        filter: ['==', '$type', 'Point'],
        paint: {
          'circle-radius': [
            'case',
            ['boolean', ['get', 'selected'], false],
            10,
            ['boolean', ['get', 'camera'], false],
            7,
            5,
          ],
          'circle-color': ['get', 'color'],
          'circle-opacity': ['case', ['boolean', ['get', 'active'], true], 0.95, 0.35],
          'circle-stroke-color': [
            'case',
            ['boolean', ['get', 'selected'], false],
            '#00b0ff',
            ['boolean', ['get', 'important'], false],
            '#000000',
            '#ffffff',
          ],
          'circle-stroke-width': [
            'case',
            ['boolean', ['get', 'selected'], false],
            4,
            ['boolean', ['get', 'important'], false],
            3,
            1.5,
          ],
        },
      },
      {
        key: 'label',
        type: 'symbol',
        filter: ['all', ['==', '$type', 'Point'], ['!=', 'label', '']],
        layout: {
          'text-field': ['get', 'label'],
          'text-font': findFonts(map),
          'text-size': 12,
          'text-offset': [0, 1.4],
          'text-anchor': 'top',
          'text-allow-overlap': true,
        },
        paint: {
          'text-halo-color': 'white',
          'text-halo-width': 1.5,
        },
      },
    ],
    layersDeps: [],
    data,
    dataDeps: [data],
  });

  const pointsLayer = `${id}-points`;

  useEffect(() => {
    const hit = (event) => {
      if (!map.getLayer(pointsLayer)) return null;
      const features = map.queryRenderedFeatures(event.point, { layers: [pointsLayer] });
      const feature = features.find((f) => !f.properties.draft && f.properties.id != null);
      if (!feature) return null;
      return handlersRef.current.points?.find(
        (p) => String(p.id) === String(feature.properties.id),
      );
    };
    let dragging = false;
    const onMove = (event) => {
      if (dragging) {
        setDragPos([event.lngLat.lng, event.lngLat.lat]);
        return;
      }
      const canvas = map.getCanvas();
      if (hit(event)) {
        canvas.style.cursor = 'pointer';
      } else {
        canvas.style.cursor = handlersRef.current.pickMode ? 'crosshair' : '';
      }
    };
    const onUp = (event) => {
      if (!dragging) return;
      dragging = false;
      map.dragPan.enable();
      setDragPos(null);
      const [lon, lat] = fromMapCoordinates(event.lngLat.lng, event.lngLat.lat);
      handlersRef.current.onDragEnd?.(lat, lon);
    };
    const onDown = (event) => {
      const point = hit(event);
      const { draggableId: dragId, onDragEnd: dragEnd } = handlersRef.current;
      if (point && dragEnd && dragId != null && String(point.id) === String(dragId)) {
        event.preventDefault();
        dragging = true;
        map.dragPan.disable();
        map.getCanvas().style.cursor = 'grabbing';
      }
    };
    const onClick = (event) => {
      const point = hit(event);
      if (point) {
        handlersRef.current.onPointClick?.(point);
      } else if (handlersRef.current.onMapClick) {
        const [lon, lat] = fromMapCoordinates(event.lngLat.lng, event.lngLat.lat);
        handlersRef.current.onMapClick(lat, lon);
      }
    };
    map.on('mousemove', onMove);
    map.on('mousedown', onDown);
    map.on('mouseup', onUp);
    map.on('click', onClick);
    return () => {
      map.off('mousemove', onMove);
      map.off('mousedown', onDown);
      map.off('mouseup', onUp);
      map.off('click', onClick);
      map.dragPan.enable();
      map.getCanvas().style.cursor = '';
    };
  }, [pointsLayer]);

  useEffect(() => {
    const coords = [...(points || []), ...(areas || [])]
      .filter(valid)
      .map((p) => toMapCoordinates(Number(p.longitude), Number(p.latitude)));
    if (coords.length) {
      const bounds = coords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(coords[0], coords[0]),
      );
      const canvas = map.getCanvas();
      map.fitBounds(bounds, {
        padding: Math.min(canvas.clientWidth, canvas.clientHeight) * 0.1,
        maxZoom: 16,
        duration: 0,
      });
    } else if (fitKey !== undefined) {
      map.jumpTo({ center: toMapCoordinates(...LAHORE), zoom: 11 });
    }
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [fitKey]);

  useEffect(() => {
    if (valid(focus)) {
      map.flyTo({
        center: toMapCoordinates(Number(focus.longitude), Number(focus.latitude)),
        zoom: Math.max(map.getZoom(), 15),
      });
    }
  }, [focus]);

  return null;
};

const RoadMap = ({ height = 520, ...props }) => (
  <Box
    sx={{
      height,
      minHeight: 320,
      position: 'relative',
      borderRadius: 1,
      overflow: 'hidden',
      border: 1,
      borderColor: 'divider',
    }}
  >
    <MapView>
      <RoadLayers {...props} />
    </MapView>
    <MapScale />
  </Box>
);

export default RoadMap;
