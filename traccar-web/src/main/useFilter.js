import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';
import { getDeviceState, stateTab } from '../common/util/xmartStatus';

export default (
  keyword,
  filter,
  filterSort,
  filterMap,
  positions,
  setFilteredDevices,
  setFilteredPositions,
) => {
  const groups = useSelector((state) => state.groups.items);
  const devices = useSelector((state) => state.devices.items);
  const customer = useSelector((state) => state.devices.customer);
  const portal = useSelector((state) => state.devices.portal || {});

  useEffect(() => {
    const deviceGroups = (device) => {
      const groupIds = [];
      let { groupId } = device;
      while (groupId) {
        groupIds.push(groupId);
        groupId = groups[groupId]?.groupId || 0;
      }
      return groupIds;
    };

    const customerIds = customer ? new Set(customer.deviceIds) : null;
    const filtered = Object.values(devices)
      .filter((device) => !customerIds || customerIds.has(device.id))
      // portal vehicles (not on this account) only show while opened from the portal
      .filter((device) => !portal[device.id] || (customerIds && customerIds.has(device.id)))
      // tabs by the state shown on the row: online = moving / idle / static, offline, inactive
      .filter(
        (device) =>
          !filter.statuses.length ||
          filter.statuses.includes(stateTab(getDeviceState(device, positions[device.id]))),
      )
      .filter(
        (device) =>
          !filter.groups.length || deviceGroups(device).some((id) => filter.groups.includes(id)),
      )
      .filter(
        (device) =>
          !filter.geofences.length ||
          (positions[device.id]?.geofenceIds || []).some((id) => filter.geofences.includes(id)),
      )
      .filter((device) => {
        const lowerCaseKeyword = keyword.toLowerCase();
        return [device.name, device.uniqueId, device.phone, device.model, device.contact].some(
          (s) => s && s.toLowerCase().includes(lowerCaseKeyword),
        );
      });
    switch (filterSort) {
      case 'name':
        filtered.sort((device1, device2) => device1.name.localeCompare(device2.name));
        break;
      case 'lastUpdate':
        filtered.sort((device1, device2) => {
          const time1 = device1.lastUpdate ? dayjs(device1.lastUpdate).valueOf() : 0;
          const time2 = device2.lastUpdate ? dayjs(device2.lastUpdate).valueOf() : 0;
          return time2 - time1;
        });
        break;
      default:
        break;
    }
    setFilteredDevices(filtered);
    setFilteredPositions(
      filterMap
        ? filtered.map((device) => positions[device.id]).filter(Boolean)
        : Object.values(positions).filter(
            (position) => !customerIds || customerIds.has(position.deviceId),
          ),
    );
  }, [
    keyword,
    filter,
    filterSort,
    filterMap,
    groups,
    devices,
    customer,
    positions,
    setFilteredDevices,
    setFilteredPositions,
  ]);
};
