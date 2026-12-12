// alert kinds of the Alarm Console and dashboard: one chip per kind, each with its colour and level
export const ALERT_KINDS = [
  { key: 'overspeed', label: 'Overspeed', color: '#DC2626', severity: 'high' },
  { key: 'geofenceIn', label: 'Geofence In', color: '#2563EB', severity: 'medium' },
  { key: 'geofenceOut', label: 'Geofence Out', color: '#EA580C', severity: 'medium' },
  { key: 'ignitionOn', label: 'Ignition On', color: '#16A34A', severity: 'low' },
  { key: 'ignitionOff', label: 'Ignition Off', color: '#0891B2', severity: 'low' },
  { key: 'stopped', label: 'Stop', color: '#7C3AED', severity: 'low' },
  { key: 'moving', label: 'Moving', color: '#059669', severity: 'low' },
  { key: 'powerCut', label: 'Power Cut', color: '#B91C1C', severity: 'high' },
  { key: 'lowBattery', label: 'Low Battery', color: '#DB2777', severity: 'medium' },
  { key: 'sos', label: 'SOS', color: '#991B1B', severity: 'high' },
  { key: 'offline', label: 'Offline', color: '#475569', severity: 'medium' },
  { key: 'online', label: 'Online', color: '#0D9488', severity: 'low' },
  { key: 'other', label: 'Other', color: '#64748B', severity: 'low' },
];

export const kindInfo = Object.fromEntries(ALERT_KINDS.map((k) => [k.key, k]));

export const alertKind = (event) => {
  switch (event.type) {
    case 'deviceOverspeed':
      return 'overspeed';
    case 'geofenceEnter':
      return 'geofenceIn';
    case 'geofenceExit':
      return 'geofenceOut';
    case 'ignitionOn':
      return 'ignitionOn';
    case 'ignitionOff':
      return 'ignitionOff';
    case 'deviceStopped':
      return 'stopped';
    case 'deviceMoving':
      return 'moving';
    case 'deviceOffline':
    case 'deviceUnknown':
      return 'offline';
    case 'deviceOnline':
      return 'online';
    case 'alarm': {
      const alarm = event.attributes?.alarm || '';
      if (alarm.includes('sos')) return 'sos';
      if (alarm.includes('powerCut') || alarm.includes('powerOff')) return 'powerCut';
      if (alarm.includes('lowBattery') || alarm.includes('lowPower')) return 'lowBattery';
      if (alarm.includes('overspeed')) return 'overspeed';
      return 'other';
    }
    default:
      return 'other';
  }
};

export const alertMessage = (event, deviceName, geofenceName) => {
  const kind = alertKind(event);
  switch (kind) {
    case 'overspeed': {
      const speed = event.attributes?.speed;
      return speed ? `Speed ${Math.round(speed * 1.852)} km/h` : 'Speed limit crossed';
    }
    case 'geofenceIn':
      return `Entered ${geofenceName || 'geofence'}`;
    case 'geofenceOut':
      return `Left ${geofenceName || 'geofence'}`;
    case 'ignitionOn':
      return 'Engine started (ACC ON)';
    case 'ignitionOff':
      return 'Engine stopped (ACC OFF)';
    case 'stopped':
      return 'Vehicle stopped';
    case 'moving':
      return 'Vehicle started moving';
    case 'offline':
      return 'Tracker went offline';
    case 'online':
      return 'Tracker came online';
    case 'powerCut':
      return 'Tracker power was cut';
    case 'lowBattery':
      return 'Tracker battery is low';
    case 'sos':
      return 'SOS button pressed';
    default:
      return event.attributes?.alarm ? `Alarm: ${event.attributes.alarm}` : event.type;
  }
};

// events of many vehicles, in batches (long address lines are refused by the server)
export const loadEvents = async (ids, from, to, signal) => {
  const result = [];
  for (let i = 0; i < ids.length; i += 80) {
    const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
    ids.slice(i, i + 80).forEach((id) => query.append('deviceId', id));

    const response = await fetch(`api/reports/events?${query.toString()}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (response.ok) {
      result.push(...(await response.json()));
    }
  }
  result.sort((a, b) => new Date(b.eventTime) - new Date(a.eventTime));
  return result;
};
