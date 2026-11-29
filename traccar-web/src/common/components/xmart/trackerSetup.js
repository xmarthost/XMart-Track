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
  'Concox GT06N',
  'Sinotrack ST-901',
  'Coban GPS303',
  'Teltonika FMB920',
];

export const models = catalog.map(([name, protocol, port]) => ({ name, protocol, port }));
models.push({ name: 'JT808 compatible', protocol: 'jt808', port: 5015 });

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
