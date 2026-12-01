import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import useFeatures from '../../common/util/useFeatures';
import dimensions from '../../common/theme/dimensions';
import { map } from '../core/MapView';
import { usePrevious } from '../../reactHelper';
import { useAttributePreference } from '../../common/util/preferences';
import { toMapCoordinates, xmZoom } from '../core/mapUtil';

const MapSelectedDevice = () => {
  const features = useFeatures();
  const currentTime = useSelector((state) => state.devices.selectTime);
  const currentId = useSelector((state) => state.devices.selectedId);
  const previousTime = usePrevious(currentTime);
  const previousId = usePrevious(currentId);

  const selectZoom = useAttributePreference('web.selectZoom', xmZoom());
  const mapFollow = useAttributePreference('mapFollow', true);

  const position = useSelector((state) => state.session.positions[currentId]);

  const previousPosition = usePrevious(position);

  // XMart: a vehicle without any location yet (new tracker): show the open sea at 0,0, like other
  // tracking apps, instead of leaving the map on another vehicle's place
  useEffect(() => {
    if (currentId && !position && (currentId !== previousId || currentTime !== previousTime)) {
      map.easeTo({ center: toMapCoordinates(0, 0), zoom: 3 });
    }
  }, [currentId, previousId, currentTime, previousTime, position]);

  useEffect(() => {
    const positionChanged =
      position &&
      (!previousPosition ||
        position.latitude !== previousPosition.latitude ||
        position.longitude !== previousPosition.longitude);

    if (
      (currentId !== previousId ||
        currentTime !== previousTime ||
        (mapFollow && positionChanged)) &&
      position
    ) {
      map.easeTo({
        center: toMapCoordinates(position.longitude, position.latitude),
        zoom: currentId !== previousId ? selectZoom : Math.max(map.getZoom(), selectZoom),
        offset: [
          0,
          features.disableStatusCard || window.innerWidth < 900
            ? 0
            : -dimensions.popupMapOffset / 2,
        ],
      });
    }
  }, [
    currentId,
    previousId,
    currentTime,
    previousTime,
    mapFollow,
    position,
    previousPosition,
    selectZoom,
    features.disableStatusCard,
  ]);

  return null;
};

export default MapSelectedDevice;
