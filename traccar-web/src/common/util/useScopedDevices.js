import { useMemo } from 'react';
import { useSelector } from 'react-redux';

// The vehicles of the customer chosen in the top search box (dealers / admin), or all vehicles of this
// account when none is chosen. Lists, reports, playback and alarms use it, so every page shows only
// the chosen customer's vehicles and data.
const useScopedDevices = (equality) => {
  const items = useSelector((state) => state.devices.items, equality);
  const customer = useSelector((state) => state.devices.customer);
  return useMemo(() => {
    if (!customer) return items;
    const ids = new Set(customer.deviceIds);
    return Object.fromEntries(Object.entries(items).filter(([id]) => ids.has(Number(id))));
  }, [items, customer]);
};

export default useScopedDevices;
