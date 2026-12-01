import { useSelector } from 'react-redux';
import { useTheme } from '@mui/material/styles';
import useMapLayer from '../core/useMapLayer';
import { useAttributePreference } from '../../common/util/preferences';
import { toMapCoordinates } from '../core/mapUtil';
import { useTranslation } from '../../common/components/LocalizationProvider';

const MapLiveRoutes = ({ deviceIds }) => {
  const theme = useTheme();
  const t = useTranslation();

  // XMart: the live line is the account's own setting (the same as in the app, Layout & theme):
  // off by default, colour of the user's choice; "selected" / "all" from the map preferences
  const user = useSelector((state) => state.session.user);
  const liveTrail = Boolean(user?.attributes?.['xm.liveTrail']);
  const trailColor = user?.attributes?.['xm.liveTrailColor'] || '#22C55E';
  const preference = useAttributePreference('mapLiveRoutes', 'selected');
  const type = liveTrail ? (preference === 'none' ? 'selected' : preference) : 'none';

  const devices = useSelector((state) => state.devices.items);
  const selectedDeviceId = useSelector((state) => state.devices.selectedId);

  const history = useSelector((state) => state.session.history);

  const mapLineWidth = Math.max(useAttributePreference('mapLineWidth', 2), 4);
  const mapLineOpacity = useAttributePreference('mapLineOpacity', 1);

  const visibleIds = deviceIds
    .filter(() => type !== 'none')
    .filter((id) => (type === 'selected' ? id === selectedDeviceId : true))
    .filter((id) => history.hasOwnProperty(id))
    .filter((id) => devices[id]);

  useMapLayer({
    layers: [
      {
        type: 'line',
        metadata: { 'traccar:title': t('mapLiveRoutes') },
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': ['get', 'opacity'],
        },
      },
    ],
    layersDeps: [t],
    data: {
      type: 'FeatureCollection',
      features: visibleIds.map((deviceId) => ({
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: history[deviceId].map(([longitude, latitude]) =>
            toMapCoordinates(longitude, latitude),
          ),
        },
        properties: {
          color: trailColor,
          width: mapLineWidth,
          opacity: mapLineOpacity,
        },
      })),
    },
    dataDeps: [
      theme,
      type,
      trailColor,
      devices,
      selectedDeviceId,
      history,
      deviceIds,
      mapLineWidth,
      mapLineOpacity,
    ],
  });

  return null;
};

export default MapLiveRoutes;
