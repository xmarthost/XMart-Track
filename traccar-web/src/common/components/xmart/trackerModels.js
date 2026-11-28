// Tracker models offered in the quick "Add device" dialog. Each model maps to the Traccar
// protocol/port it reports on and the SMS commands that point it to this server.
// {mode} (0 = IP address, 1 = domain), {host}, {port} and {apn} are replaced when shown to the user. Admins can override the
// server command with the server attribute "xm.serverCommand".
export const trackerModels = [
  {
    id: 'wanway-g19s',
    name: 'WanWay G19S (Wired)',
    protocol: 'gt06',
    port: 5023,
    serverCommand: 'SERVER,{mode},{host},{port},0#',
    apnCommand: 'APN,{apn}#',
    checkCommand: 'status#',
    resetCommand: 'RESET#',
    // From the G19S user manual (section 4, SMS Command)
    sosCommand: 'sos,a,{numbers}#',
    centerCommand: 'center,a,{number}#',
    locationCommand: 'DW',
    statusCommand: 'status#',
  },
  {
    id: 'concox-gt06',
    name: 'Concox / GT06 compatible',
    protocol: 'gt06',
    port: 5023,
    serverCommand: 'SERVER,{mode},{host},{port},0#',
    apnCommand: 'APN,{apn}#',
    checkCommand: 'PARAM#',
    resetCommand: 'RESET#',
  },
  {
    id: 'micodus-mv710g',
    name: 'MiCODUS MV710G',
    protocol: 'jt808',
    port: 5015,
    serverCommand: 'SERVER,{mode},{host},{port}#',
    apnCommand: 'APN,{apn}#',
    checkCommand: 'PARAM#',
    resetCommand: 'RESET#',
  },
  {
    id: 'jt808',
    name: 'JT808 compatible',
    protocol: 'jt808',
    port: 5015,
    serverCommand: 'SERVER,{mode},{host},{port},0#',
    apnCommand: 'APN,{apn}#',
    checkCommand: 'PARAM#',
    resetCommand: 'RESET#',
  },
];

// Common Pakistani mobile operator APNs.
export const apnPresets = [
  { id: 'jazz', name: 'Jazz', apn: 'jazzconnect.mobilinkworld.com' },
  { id: 'zong', name: 'Zong', apn: 'zonginternet' },
  { id: 'telenor', name: 'Telenor', apn: 'internet' },
  { id: 'ufone', name: 'Ufone', apn: 'ufone.internet' },
];

export const isIp = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host || '');

export const fillCommand = (template, values) =>
  Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, value ?? ''),
    template || '',
  );
