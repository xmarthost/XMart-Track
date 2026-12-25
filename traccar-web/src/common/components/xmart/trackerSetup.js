// Tracker model catalog (every model Traccar supports, from scripts/gen-tracker-catalog.py) and the
// setup for each: which server port it uses and the SMS commands that point it to our server IP.
// Same file as the app's mobile/src/state/trackerSetup.js (keep them in step).
import catalog from '../../../resources/trackerCatalog.json';

// old model names saved on vehicles before the catalog
const ALIASES = {
  'wanway g19s (wired)': 'WanWay G19S',
  'concox / gt06 compatible': 'Concox GT06N',
  'jt808 compatible': 'JT808 compatible',
};

// models we use most, shown first
const FEATURED = [
  'WanWay G19S',
  'MiCODUS MV710G',
  'H20P 4CH Video',
  'H18P Video',
  'Concox GT06N',
  'Sinotrack ST-901',
  'Coban GPS303',
  'Teltonika FMB920',
];

export const models = catalog.map(([name, protocol, port]) => ({ name, protocol, port }));
models.push({ name: 'JT808 compatible', protocol: 'jt808', port: 5015 });
// video cameras (JT/T 808 location + JT/T 1078 video); video = number of camera channels
models.push({ name: 'H20P 4CH Video', protocol: 'jt808', port: 5015, video: 4 });
models.push({ name: 'H18P Video', protocol: 'jt808', port: 5015, video: 3 });
models.push({ name: 'JT1078 Video camera', protocol: 'jt808', port: 5015, video: 4 });

// cameras the dash cam itself reported (server asks it on every connection), kept per vehicle
const reportedCameras = new Map();

// camera channels of a vehicle: the vehicle's "videoChannels" attribute (set by hand), else the number of
// cameras the dash cam reported, else its model
export const videoChannels = (device, position) => {
  const set = Number(device?.attributes?.videoChannels);
  if (set > 0) return set;
  const reported = Number(position?.attributes?.videoChannels);
  if (reported > 0 && device?.id) reportedCameras.set(device.id, reported);
  const known = reportedCameras.get(device?.id);
  if (known > 0) return known;
  return findModel(device?.model)?.video || 0;
};

// the cameras to show: channels that report "video signal lost" (JT/T 1078 0x15, bit per channel) and channels
// the server found without a picture (missing) are left out; a dash cam reports how many cameras it can take,
// not how many are plugged in
export const cameraList = (device, position, missing = []) => {
  const count = videoChannels(device, position);
  const all = Array.from({ length: Math.max(count, 1) }, (_, i) => i + 1);
  const loss = Number(position?.attributes?.videoLoss) || 0;
  const shown = all.filter((ch) => !(loss & (1 << (ch - 1))) && !missing.includes(ch));
  return shown.length ? shown : all;
};

const byName = new Map(models.map((m) => [m.name.toLowerCase(), m]));

export const featuredModels = FEATURED.map((n) => byName.get(n.toLowerCase())).filter(Boolean);

export const findModel = (name) => {
  if (!name) return null;
  const key = name.trim().toLowerCase();
  return byName.get(ALIASES[key]?.toLowerCase() || key) || null;
};

const normalize = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');

// search by brand, model or protocol: "g19", "mv710", "teltonika fmb", "gt06"
export const searchModels = (query, limit = 80) => {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return featuredModels;
  const result = [];
  for (const m of models) {
    const hay = `${m.name} ${m.protocol}`.toLowerCase();
    const compact = normalize(hay);
    if (words.every((w) => hay.includes(w) || compact.includes(normalize(w)))) {
      result.push(m);
      if (result.length >= limit) break;
    }
  }
  return result;
};

// clone trackers do not say which protocol they use: the server listens on all of these
export const CLONE_PORTS = [
  { protocol: 'gps103', port: 5001 },
  { protocol: 'tk103', port: 5002 },
  { protocol: 'h02', port: 5013 },
  { protocol: 'gt06', port: 5023 },
];

export const isIp = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host || '');

// The setup of one model: port(s) and the commands to send by SMS to the tracker SIM.
// steps: [{ label, command }]; note: extra advice
export function setupFor(model, host, apn = 'jazzconnect.mobilinkworld.com') {
  if (!model) return null;
  const { name, protocol, port } = model;
  const n = name.toLowerCase();
  const mode = isIp(host) ? 0 : 1;
  const ports =
    protocol === 'clone' ? CLONE_PORTS : protocol === 'relay' ? [] : [{ protocol, port }];
  const steps = [];
  let note = '';

  if (model.video) {
    const h18 = n.includes('h18');
    const wifi = true;
    const server = (slot) =>
      `${slot}\nServer / IP: ${host}\nPort: ${port}\nProtocol type: JT808-2013 (2019 also works)\nPlatform type: 808 standard protocol platform`;
    if (h18) {
      steps.push({
        wifi,
        label:
          'Vehicle ACC ON, wait 1 minute. Phone: mobile data OFF, then join the camera WiFi WWAP-xxxx',
        command: 'WiFi password: 12345678',
      });
      steps.push({
        wifi,
        label:
          'Open the "IOV VT" app -> Login -> Configuration -> Vehicle: note the JTID (12 digits, e.g. 018271201690). Enter the JTID as IMEI here in XMart Track - not the IMEI on the box and not the "Device ID" line.',
        command: 'JTID = IMEI in XMart Track',
      });
      steps.push({
        wifi,
        label:
          'Configuration -> Platform (4 servers). If Server 1 is "locked" (still WanWay), do not touch it: use Server 2. Tick Enable, fill in, press Preservation (Save).',
        command: server('Server 2 (or Server 1 if not locked)'),
      });
      steps.push({
        wifi,
        label: 'Configuration -> Network: APN of the SIM -> Preservation (Save)',
        command: apn,
      });
      steps.push({
        wifi,
        label:
          'Check: Configuration Status -> Platform. Our server must show "Online" within 1-2 minutes.',
        command: 'Server 2: Online',
      });
    } else {
      steps.push({
        wifi,
        label:
          'Vehicle ACC ON, wait 1 minute. Phone: mobile data OFF, then join the camera WiFi (name = IMEI)',
        command: 'WiFi password: 12345678',
      });
      steps.push({
        wifi,
        label: 'Phone browser: open the settings page -> Platform',
        command: 'http://192.168.1.1:442/set',
      });
      steps.push({
        wifi,
        label:
          'Platform: write the camera IMEI (the WiFi name, 15 digits) in Device Number and Device ID, and enter the same IMEI here. If the Main Server is locked (WanWay), leave it and fill in the Sub Server (protocol 2019).',
        command: server('Main Server (or Sub Server if Main is locked)'),
      });
      steps.push({
        wifi,
        label: 'Dial page: APN of the SIM, then Save (the camera restarts)',
        command: apn,
      });
    }
    note =
      "No SMS and no reset are needed: the camera is set up over its own WiFi, and only the server slot changes (WanWay can stay in its locked slot, the camera then reports to both). Use the server IP, not a domain. Do not factory reset: the reset command is not published and a reset can bring back the WanWay settings. If the vehicle does not come online: check the APN, that the SIM has data (camera Status page: Dial YES, Signal above 0, otherwise check the 4G antenna), and that the IMEI entered here is the number the camera sends (H20P: its IMEI; H18P: the JTID in IOV VT -> Vehicle). The camera's SMS SERVER command answers SET OK but did not move the video platform in our test, so use WiFi.";
    return {
      name,
      protocol,
      port,
      ports: [
        { protocol, port },
        { protocol: 'jt1078 (video)', port: 5263 },
      ],
      steps,
      note,
      video: model.video,
    };
  }

  if (protocol === 'relay') {
    note =
      'This Bluetooth tag reports through Google / Apple tag networks, not to a GPS server. It cannot be used with XMart Track.';
  } else if (protocol === 'clone') {
    steps.push({
      label: 'Point the tracker to this server (most clones)',
      command: `adminip123456 ${host} 5001`,
    });
    steps.push({ label: 'Internet (APN)', command: `apn123456 ${apn}` });
    steps.push({ label: 'Switch to GPRS mode', command: 'gprs123456' });
    note =
      'Clone trackers use different protocols. If the tracker does not show online with port 5001, try port 5013 (H02) or 5023 (GT06) in the first command.';
  } else if (protocol === 'gt06') {
    steps.push({
      label: 'Point the tracker to this server',
      command: `SERVER,${mode},${host},${port},0#`,
    });
    steps.push({ label: 'Internet (APN)', command: `APN,${apn}#` });
    steps.push({ label: 'Real-time updates (10 s driving)', command: 'TIMER,10,300#' });
  } else if (protocol === 'jt808' && n.includes('micodus')) {
    steps.push({
      label: 'Point the tracker to this server',
      command: `SERVER,${mode},${host},${port}#`,
    });
    steps.push({ label: 'Internet (APN)', command: `APN,${apn}#` });
    steps.push({ label: 'Real-time updates (10 s / 3 min)', command: 'TIMER,10,180#' });
  } else if (protocol === 'jt808') {
    steps.push({
      label: 'Point the tracker to this server',
      command: `SERVER,${mode},${host},${port},0#`,
    });
    steps.push({ label: 'Internet (APN)', command: `APN,${apn}#` });
    note =
      'JT808 trackers from different makers use different SMS formats; if the tracker does not answer, check its manual for the server command.';
  } else if (protocol === 'h02' && (n.includes('sinotrack') || n.includes('st-90'))) {
    steps.push({
      label: 'Point the tracker to this server (password 0000)',
      command: `8040000 ${host} ${port}`,
    });
    steps.push({ label: 'Internet (APN)', command: `8030000 ${apn}` });
    steps.push({ label: 'Upload every 10 s', command: '8050000 10' });
  } else if (protocol === 'h02' && n.includes('micodus')) {
    steps.push({
      label: 'Point the tracker to this server',
      command: `SERVER,${mode},${host},${port}#`,
    });
    steps.push({ label: 'Internet (APN)', command: `APN,${apn}#` });
  } else if (['gps103', 'tk103', 'xexun', 'xexun2'].includes(protocol)) {
    steps.push({
      label: 'Point the tracker to this server (password 123456)',
      command: `adminip123456 ${host} ${port}`,
    });
    steps.push({ label: 'Internet (APN)', command: `apn123456 ${apn}` });
    steps.push({ label: 'Switch to GPRS mode', command: 'gprs123456' });
    steps.push({ label: 'Upload every 30 s', command: 't030s***n123456' });
  } else if (protocol === 'teltonika') {
    steps.push({
      label: 'Server and port (two spaces at the start)',
      command: `  setparam 2004:${host};2005:${port};2006:0`,
    });
    steps.push({ label: 'Internet (APN)', command: `  setparam 2001:${apn}` });
    note =
      'Teltonika can also be set with the Teltonika Configurator (PC): Server = IP, Port, Protocol = TCP.';
  } else if (protocol === 'meitrack') {
    steps.push({
      label: 'Server, port and APN (password 0000)',
      command: `0000,A21,1,${host},${port},${apn},,`,
    });
  } else if (protocol === 'watch') {
    steps.push({
      label: 'Point the watch to this server (password 123456)',
      command: `pw,123456,ip,${host},${port}#`,
    });
    steps.push({ label: 'Internet (APN)', command: `pw,123456,apn,${apn}#` });
  } else if (protocol === 'osmand') {
    steps.push({
      label: 'In the Traccar Client / OsmAnd app, server URL',
      command: `http://${host}:${port}`,
    });
    note = 'Phone apps: the device identifier in the app must match the IMEI / ID entered here.';
  } else if (protocol === 'gl200') {
    steps.push({
      label: 'Server (Queclink, password = device model, e.g. gv300)',
      command: `AT+GTSRI=gv300,3,,1,${host},${port},0.0.0.0,0,,0,0,0,,,FFFF$`,
    });
    note =
      'Queclink: replace "gv300" with the tracker model / password, or set Server and Port with the Queclink Manage Tool.';
  } else {
    note = `Set the server to ${host}, port ${port} (TCP) with the tracker's SMS command or setup tool from its manual. Then set the APN of the SIM.`;
  }
  return { name, protocol, port, ports, steps, note };
}
