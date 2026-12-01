import { useCallback, useState } from 'react';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useDispatch, useSelector } from 'react-redux';
import MapView from '../map/core/MapView';
import MapSelectedDevice from '../map/main/MapSelectedDevice';
import MapAccuracy from '../map/main/MapAccuracy';
import MapGeofence from '../map/MapGeofence';
import MapCurrentLocation from '../map/MapCurrentLocation';
import PoiMap from '../map/main/PoiMap';
import MapPadding from '../map/MapPadding';
import { devicesActions } from '../store';
import MapDefaultCamera from '../map/main/MapDefaultCamera';
import MapLiveRoutes from '../map/main/MapLiveRoutes';
import MapPositionMarkers from '../map/MapPositionMarkers';
import MapOverlay from '../map/overlay/MapOverlay';
import MapGeocoder from '../map/control/MapGeocoder';
import MapScale from '../map/MapScale';
import MapRuler from '../map/control/MapRuler';
import MapNotification from '../map/control/MapNotification';
import useFeatures from '../common/util/useFeatures';

const MainMap = ({ filteredPositions, selectedPosition, onEventsClick, bare = false }) => {
  const theme = useTheme();
  const dispatch = useDispatch();

  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const eventsAvailable = useSelector((state) => !!state.events.items.length);

  const features = useFeatures();

  const [rulerActive, setRulerActive] = useState(false);

  // XMart: the selected vehicle has no location yet (new tracker): a grey car at 0,0 in the sea
  // and a note, never another vehicle's place
  const selectedId = useSelector((state) => state.devices.selectedId);
  const selectedDevice = useSelector((state) => state.devices.items[selectedId]);
  const hasPosition = useSelector((state) => Boolean(state.session.positions[selectedId]));
  const noLocation = Boolean(selectedDevice) && !hasPosition;
  const markerPositions = noLocation
    ? [
        ...filteredPositions,
        {
          id: -selectedId,
          deviceId: selectedId,
          latitude: 0,
          longitude: 0,
          course: 0,
          attributes: {},
          xmNoFix: true,
        },
      ]
    : filteredPositions;

  const onMarkerClick = useCallback(
    (_, deviceId) => {
      dispatch(devicesActions.selectId(deviceId));
    },
    [dispatch],
  );

  return (
    <>
      <MapView bare={bare}>
        <MapOverlay />
        <MapGeofence />
        <MapAccuracy positions={filteredPositions} />
        <MapLiveRoutes deviceIds={filteredPositions.map((p) => p.deviceId)} />
        <PoiMap />
        <MapPositionMarkers
          positions={markerPositions}
          onMarkerClick={onMarkerClick}
          selectedPosition={selectedPosition}
          showStatus
          disabled={rulerActive}
        />
        <MapDefaultCamera filteredPositions={filteredPositions} />
        <MapSelectedDevice />
        {!bare && <MapRuler positions={filteredPositions} onActiveChange={setRulerActive} />}
        {!bare && !features.disableEvents && (
          <MapNotification enabled={eventsAvailable} onClick={onEventsClick} />
        )}
      </MapView>
      {noLocation && (
        <div
          style={{
            position: 'absolute',
            top: 70,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 5,
            maxWidth: 420,
            padding: '8px 14px',
            borderRadius: 12,
            background: 'rgba(15,23,42,0.88)',
            color: '#fff',
            fontSize: 13,
            fontWeight: 600,
            pointerEvents: 'none',
          }}
        >
          {`${selectedDevice.name}: no location yet. It shows at 0,0 until the tracker sends its first GPS position.`}
        </div>
      )}
      {!bare && <MapScale />}
      {!bare && <MapCurrentLocation />}
      {!bare && <MapGeocoder />}
      {desktop && !features.disableDeviceList && (
        <MapPadding
          start={
            parseInt(theme.dimensions.drawerWidthDesktop, 10) + parseInt(theme.spacing(1.5), 10)
          }
        />
      )}
    </>
  );
};

export default MainMap;
