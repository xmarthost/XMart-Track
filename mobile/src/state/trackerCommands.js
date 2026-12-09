import { findModel } from './trackerSetup';

// type: Traccar command type; data: text command ({key} replaced by the field values)
// WanWay G19S / Concox (GT06 protocol)
export const gt06Groups = [
  {
    title: 'Control',
    category: 'engine',
    items: [
      { label: 'Engine stop (cut fuel)', icon: 'power-settings-new', type: 'engineStop', danger: true },
      { label: 'Engine resume', icon: 'play-circle-outline', type: 'engineResume' },
    ],
  },
  {
    title: 'Data upload',
    category: 'upload',
    items: [
      {
        label: 'Upload interval',
        icon: 'timer',
        data: 'TIMER,{moving},{parked}#',
        fields: [
          { key: 'moving', label: 'While driving (seconds)', initial: '10', numeric: true },
          { key: 'parked', label: 'While parked / ACC off (seconds)', initial: '300', numeric: true },
        ],
        note: 'Lower = more real-time tracking and more data use. 10 s while driving is recommended.',
      },
      { label: 'Real-time mode (10 s / 5 min)', icon: 'bolt', data: 'TIMER,10,300#' },
      { label: 'Battery saver (60 s / 30 min)', icon: 'battery-saver', data: 'TIMER,60,1800#' },
    ],
  },
  {
    title: 'SMS from tracker SIM',
    category: 'numbers',
    items: [
      {
        label: 'Google Maps link in tracker SMS',
        icon: 'map',
        data: 'LANG,0#',
        note: 'Tracker alarm SMS will carry a maps.google.com link instead of carhere.net.',
      },
      {
        label: 'Check SMS link setting',
        icon: 'fact-check',
        data: 'GPRSSET#',
        note: 'The reply shows URL:http://maps.google.com/maps?q= when the Google link is active.',
      },
      { label: 'ACC SMS alert ON', icon: 'notifications-active', data: 'ACCALM,ON,1#' },
      { label: 'ACC SMS alert OFF', icon: 'notifications-off', data: 'ACCALM,OFF#' },
      {
        label: 'Set center number',
        icon: 'contact-phone',
        data: 'center,a,{value}#',
        fields: [{ key: 'value', label: 'Mobile number', phone: true }],
      },
      {
        label: 'SOS numbers (up to 3)',
        icon: 'sos',
        data: 'SOS,A,{sos1},{sos2},{sos3}#',
        fields: [
          { key: 'sos1', label: 'SOS number 1', phone: true },
          { key: 'sos2', label: 'SOS number 2 (optional)', phone: true, optional: true },
          { key: 'sos3', label: 'SOS number 3 (optional)', phone: true, optional: true },
        ],
        // a number left empty keeps its place: SOS,A,,num2#
        build: (v) => {
          const list = [v.sos1, v.sos2, v.sos3].map((n) => (n || '').trim());
          while (list.length && !list[list.length - 1]) list.pop();
          return `SOS,A,${list.join(',')}#`;
        },
        note: 'The tracker calls / sends SMS to these numbers on SOS and alarms. Sending again replaces the list.',
      },
      { label: 'Check SOS numbers', icon: 'contact-phone', data: 'SOS#' },
      { label: 'Delete all SOS numbers', icon: 'phonelink-erase', data: 'SOS,D,1,2,3#' },
      { label: 'Delete center number', icon: 'phone-disabled', data: 'CENTER,D#' },
    ],
  },
  {
    title: 'Alarms and protection',
    category: 'protection',
    items: [
      { label: 'Vibration alarm ON', icon: 'vibration', data: 'SENALM,ON,{way}#', fields: [{ key: 'way', label: 'Alert way: 0 app only, 1 app + SMS, 2 app + SMS + call', initial: '0', numeric: true, min: 0, max: 2 }] },
      { label: 'Vibration alarm OFF', icon: 'vibration', data: 'SENALM,OFF#' },
      {
        label: 'Overspeed alarm ON',
        icon: 'speed',
        data: 'SPEED,ON,{sec},{kmh},{way}#',
        fields: [
          { key: 'kmh', label: 'Speed limit (km/h)', initial: '100', numeric: true, min: 10, max: 255 },
          { key: 'sec', label: 'Faster than the limit for (seconds)', initial: '20', numeric: true, min: 5, max: 600 },
          { key: 'way', label: 'Alert way: 0 app only, 1 app + SMS, 2 app + SMS + call', initial: '0', numeric: true, min: 0, max: 2 },
        ],
      },
      { label: 'Overspeed alarm OFF', icon: 'speed', data: 'SPEED,OFF#' },
      {
        label: 'Arm delay after parking',
        icon: 'lock-clock',
        data: 'DEFENSE,{min}#',
        fields: [{ key: 'min', label: 'Minutes after engine off (1–60)', initial: '10', numeric: true, min: 1, max: 60 }],
      },
      {
        label: 'Extra point on turns (smoother route)',
        icon: 'turn-right',
        data: 'ANGLEREP,ON,{angle},{sec}#',
        fields: [
          { key: 'angle', label: 'Turn angle (degrees, 5–180)', initial: '30', numeric: true, min: 5, max: 180 },
          { key: 'sec', label: 'Detecting time (seconds, 2–5)', initial: '3', numeric: true, min: 2, max: 5 },
        ],
      },
      { label: 'Extra point on turns OFF', icon: 'turn-right', data: 'ANGLEREP,OFF#' },
    ],
  },
  {
    title: 'Query',
    category: 'info',
    items: [
      { label: 'Status', icon: 'info-outline', data: 'status#' },
      { label: 'Location', icon: 'my-location', data: 'DW' },
      { label: 'Google Maps link', icon: 'map', data: 'URL#' },
      { label: 'Address', icon: 'home', data: 'WHERE#' },
      { label: 'Parameters', icon: 'tune', data: 'PARAM#' },
      { label: 'Version', icon: 'memory', data: 'VERSION#' },
      { label: 'Restart tracker', icon: 'restart-alt', data: 'RESET#', note: 'The tracker is back in about 1 minute.' },
      {
        label: 'Tracker SMS time zone (GMT+5)',
        icon: 'schedule',
        data: 'GMT,E,5,0#',
        note: 'Only changes the time written in the tracker\'s own SMS. The server always reads tracker time as UTC.',
      },
    ],
  },
  {
    title: 'Custom',
    category: 'custom',
    items: [{ label: 'Custom command', icon: 'terminal', data: '{value}', fields: [{ key: 'value', label: 'Command text' }] }],
  },
];

// MiCODUS MV710G (JT808 protocol): commands from the MV710G printed manual ("Full SMS Commands List"),
// sent as text messages over GPRS (or by SMS with the "By SMS" button).
// Alarm way M: 0 = server only, 1 = SMS + server, 2 = SMS + server + call
const alarmWay = { key: 'way', label: 'Alert way: 0 app only, 1 app + SMS, 2 app + SMS + call', initial: '0', numeric: true, min: 0, max: 2 };
const centerPassword = { key: 'pwd', label: 'Tracker password (default 888888)', initial: '888888', numeric: true, min: 0, max: 999999 };
export const micodusGroups = [
  {
    title: 'Fuel / engine (relay)',
    category: 'engine',
    items: [
      { label: 'Cut off fuel now', icon: 'power-settings-new', data: 'RELAY,1#', danger: true, note: 'Stops the engine at once. Use only when the vehicle is safe to stop.' },
      { label: 'Cut off fuel safely', icon: 'shield', data: 'RELAY,2#', danger: true, note: 'Cuts only when the vehicle is slower than 20 km/h (or stationary without GPS).' },
      { label: 'Restore fuel', icon: 'play-circle-outline', data: 'RELAY,0#' },
    ],
  },
  {
    title: 'Arm / disarm (theft protection)',
    category: 'protection',
    items: [
      { label: 'Arm now', icon: 'lock', data: 'ARM#' },
      { label: 'Disarm now', icon: 'lock-open', data: 'DISARM#' },
      {
        label: 'Auto arm when engine is off',
        icon: 'lock-clock',
        data: 'ACCARM,ON,{sec}#',
        fields: [{ key: 'sec', label: 'Arm after engine off (seconds, 5–1800)', initial: '60', numeric: true, min: 5, max: 1800 }],
      },
      { label: 'Auto arm OFF', icon: 'lock-open', data: 'ACCARM,OFF#' },
      {
        label: 'Vibration sensor sensitivity',
        icon: 'vibration',
        data: 'LEVEL,{level}#',
        fields: [{ key: 'level', label: 'Level 1 (weak) – 9 (strong)', initial: '3', numeric: true, min: 1, max: 9 }],
      },
    ],
  },
  {
    title: 'Alarms',
    category: 'protection',
    items: [
      {
        label: 'Overspeed alarm ON',
        icon: 'speed',
        data: 'SPEED,ON,{kmh},{way}#',
        fields: [{ key: 'kmh', label: 'Speed limit (km/h, 1–255)', initial: '100', numeric: true, min: 1, max: 255 }, alarmWay],
      },
      { label: 'Overspeed alarm OFF', icon: 'speed', data: 'SPEED,OFF#' },
      { label: 'Vibration alarm ON', icon: 'vibration', data: 'SENALM,ON,{way}#', fields: [alarmWay] },
      { label: 'Vibration alarm OFF', icon: 'vibration', data: 'SENALM,OFF#' },
      {
        label: 'Movement (shift) alarm ON',
        icon: 'moving',
        data: 'SHIFT,ON,{meters},{way}#',
        fields: [{ key: 'meters', label: 'Alarm when moved more than (metres, 100–9999) with engine off', initial: '300', numeric: true, min: 100, max: 9999 }, alarmWay],
      },
      { label: 'Movement (shift) alarm OFF', icon: 'moving', data: 'SHIFT,OFF#' },
      {
        label: 'Engine ON / OFF alarm',
        icon: 'key',
        data: 'ACCALM,ON,{when},{way}#',
        fields: [{ key: 'when', label: 'When: 0 engine on, 1 engine off, 2 both', initial: '2', numeric: true, min: 0, max: 2 }, alarmWay],
      },
      { label: 'Engine ON / OFF alarm OFF', icon: 'key', data: 'ACCALM,OFF#' },
      { label: 'Power cut alarm ON', icon: 'power-off', data: 'PWRALM,ON,{way}#', fields: [{ ...alarmWay, initial: '1' }] },
      { label: 'Power cut alarm OFF', icon: 'power-off', data: 'PWRALM,OFF#' },
      {
        label: 'Low battery voltage alarm ON',
        icon: 'battery-alert',
        data: 'LVALM,ON,{volts}V,{way}#',
        fields: [{ key: 'volts', label: 'Alarm below (volts, 9–95, e.g. 11.2)', initial: '11.2', decimal: true, min: 9, max: 95 }, { ...alarmWay, initial: '1' }],
      },
      { label: 'Low battery voltage alarm OFF', icon: 'battery-alert', data: 'LVALM,OFF#' },
      { label: 'Door open alarm ON', icon: 'sensor-door', data: 'DOORALM,ON,{way}#', fields: [{ ...alarmWay, initial: '1' }], note: 'Works only when a door wire is connected to the tracker.' },
      { label: 'Door open alarm OFF', icon: 'sensor-door', data: 'DOORALM,OFF#' },
      { label: 'Show alarm settings', icon: 'list-alt', data: 'ALARM#' },
    ],
  },
  {
    title: 'Data upload',
    category: 'upload',
    items: [
      {
        label: 'Upload interval',
        icon: 'timer',
        data: 'TIMER,{moving},{parked}#',
        fields: [
          { key: 'moving', label: 'While engine is ON (seconds, 5–18000)', initial: '10', numeric: true },
          { key: 'parked', label: 'While engine is OFF (seconds, 5–18000)', initial: '180', numeric: true },
        ],
      },
      { label: 'Real-time mode (10 s / 3 min)', icon: 'bolt', data: 'TIMER,10,180#' },
      {
        label: 'Heartbeat interval',
        icon: 'favorite',
        data: 'HBT,{min}#',
        fields: [{ key: 'min', label: 'Minutes (1–60)', initial: '3', numeric: true, min: 1, max: 60 }],
      },
      {
        label: 'Extra point on turns (smoother route)',
        icon: 'turn-right',
        data: 'ANGLEREP,ON,{angle},{sec}#',
        fields: [
          { key: 'angle', label: 'Turn angle (degrees, 5–180)', initial: '30', numeric: true, min: 5, max: 180 },
          { key: 'sec', label: 'Detecting time (seconds, 2–5)', initial: '3', numeric: true, min: 2, max: 5 },
        ],
      },
      { label: 'Extra point on turns OFF', icon: 'turn-right', data: 'ANGLEREP,OFF#' },
    ],
  },
  {
    title: 'Phone numbers',
    category: 'numbers',
    items: [
      {
        label: 'SOS numbers (up to 3)',
        icon: 'sos',
        data: 'SOS,A,{sos1},{sos2},{sos3}#',
        fields: [
          { key: 'sos1', label: 'SOS number 1 (leave empty to keep)', phone: true, optional: true },
          { key: 'sos2', label: 'SOS number 2 (leave empty to keep)', phone: true, optional: true },
          { key: 'sos3', label: 'SOS number 3 (leave empty to keep)', phone: true, optional: true },
        ],
        // the manual sets single numbers by position: SOS,A,,2nd#  SOS,A,,,3rd#
        build: (v) => {
          const list = [v.sos1, v.sos2, v.sos3].map((n) => (n || '').trim());
          while (list.length && !list[list.length - 1]) list.pop();
          return `SOS,A,${list.join(',')}#`;
        },
        check: (v) => (![v.sos1, v.sos2, v.sos3].some((n) => (n || '').trim()) ? 'Enter at least one SOS number' : null),
      },
      {
        label: 'Delete SOS numbers',
        icon: 'phone-disabled',
        data: 'SOS,D,{which}#',
        fields: [{ key: 'which', label: 'Which numbers, e.g. 1 or 2,3 or 1,2,3', initial: '1,2,3' }],
        check: (v) => (/^[123](,[123]){0,2}$/.test((v.which || '').trim()) ? null : 'Write 1, 2 or 3 separated by commas'),
      },
      {
        label: 'Center number (controls the tracker by SMS)',
        icon: 'contact-phone',
        data: 'CENTER,{pwd},A,{value}#',
        fields: [{ key: 'value', label: 'Mobile number with country code, e.g. +923001234567', phone: true, initial: '+92' }, centerPassword],
      },
      { label: 'Delete center number', icon: 'phone-disabled', data: 'CENTER,{pwd},D#', fields: [centerPassword] },
    ],
  },
  {
    title: 'Mileage',
    category: 'info',
    items: [
      {
        label: 'Mileage counter ON',
        icon: 'add-road',
        data: 'MILEAGE,ON,{km}#',
        fields: [{ key: 'km', label: 'Start value (km, 0–999999, e.g. car odometer)', initial: '0', numeric: true, min: 0, max: 999999 }],
      },
      { label: 'Mileage counter OFF', icon: 'add-road', data: 'MILEAGE,OFF#' },
      { label: 'Current mileage', icon: 'speed', data: 'MILEAGE#' },
    ],
  },
  {
    title: 'Ask the tracker',
    category: 'info',
    items: [
      { label: 'Status (battery, GPS, ACC, relay, arm)', icon: 'info-outline', data: 'STATUS#' },
      { label: 'Parameters (APN, server, timer, numbers)', icon: 'tune', data: 'PARAM#' },
      { label: 'Location', icon: 'place', data: 'WHERE#' },
      { label: 'Google Maps link', icon: 'map', data: 'URL#' },
      { label: 'Address', icon: 'home', data: 'POSITION#' },
      { label: 'Version', icon: 'memory', data: 'VERSION#' },
      { label: 'IMEI', icon: 'qr-code', data: 'IMEI#' },
    ],
  },
  {
    title: 'Device',
    category: 'info',
    items: [
      // only the time in the tracker's own SMS; the data time must stay UTC (the server reads it as UTC)
      { label: 'Tracker SMS time zone GMT+5 (Pakistan)', icon: 'schedule', data: 'GMT,E,5#' },
      { label: 'Restart tracker', icon: 'restart-alt', data: 'RESTART#', note: 'The tracker is back in about 1 minute.' },
    ],
  },
  {
    title: 'Custom',
    category: 'custom',
    items: [{ label: 'Custom command', icon: 'terminal', data: '{value}', fields: [{ key: 'value', label: 'Command text' }] }],
  },
];

// Every other tracker model: the standard server commands (greyed out when the tracker cannot do
// them) and a custom text command for its own SMS / GPRS commands.
export const genericGroups = [
  {
    title: 'Control',
    category: 'engine',
    items: [
      { label: 'Engine stop (cut fuel)', icon: 'power-settings-new', type: 'engineStop', danger: true },
      { label: 'Engine resume', icon: 'play-circle-outline', type: 'engineResume' },
      { label: 'Arm (alarm on)', icon: 'lock', type: 'alarmArm' },
      { label: 'Disarm (alarm off)', icon: 'lock-open', type: 'alarmDisarm' },
    ],
  },
  {
    title: 'Device',
    category: 'info',
    items: [
      { label: 'Ask for the location now', icon: 'my-location', type: 'positionSingle' },
      { label: 'Restart tracker', icon: 'restart-alt', type: 'rebootDevice' },
    ],
  },
  {
    title: 'Custom',
    category: 'custom',
    items: [{ label: 'Custom command', icon: 'terminal', data: '{value}', fields: [{ key: 'value', label: 'Command text (from the tracker manual)' }] }],
  },
];

// Which tracker this is: from the protocol it talks (position), else from its model in the catalog.
const protocolOf = (device, position) => position?.protocol || findModel(device?.model)?.protocol || null;

export const isMicodus = (device, position) => {
  const protocol = protocolOf(device, position);
  if (/micodus|^mv\d|^ml\d/i.test(device?.model || '')) return true;
  return protocol === 'jt808' || protocol === 'huabao';
};

const isGt06 = (device, position) => {
  const protocol = protocolOf(device, position);
  return protocol === 'gt06' || (!protocol && !device?.model) || /wanway|concox|g19/i.test(device?.model || '');
};

export const trackerName = (device, position) => {
  const model = findModel(device?.model);
  if (model) return model.name;
  if (isMicodus(device, position)) return 'MiCODUS MV710G';
  return isGt06(device, position) ? 'WanWay G19S / GT06' : device?.model || 'Tracker';
};

// command groups a dealer can switch on or off for a customer (Rights)
export const COMMAND_CATEGORIES = [
  { key: 'engine', label: 'Fuel / engine control' },
  { key: 'protection', label: 'Arm, alarms and protection' },
  { key: 'upload', label: 'Upload interval' },
  { key: 'numbers', label: 'SOS and phone numbers' },
  { key: 'info', label: 'Status, location and device' },
  { key: 'custom', label: 'Custom command' },
];

// a short id for every command, used by the More page to open one directly
export const commandKey = (item) => item.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const commandGroups = (device, position) => {
  if (isMicodus(device, position)) return micodusGroups;
  if (isGt06(device, position)) return gt06Groups;
  return genericGroups;
};
