// Small helper for the road alerts admin API (/api/xmart/road). Every call returns the parsed JSON
// (or null for an empty answer) and throws an Error with the server's text, so a tab can show it.
export const ROAD_API = 'api/xmart/road';

export const roadFetch = async (path, { method = 'GET', body, contentType } = {}) => {
  const init = { method, headers: {} };
  if (body !== undefined) {
    if (contentType) {
      init.headers['Content-Type'] = contentType;
      init.body = body;
    } else {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
  }
  let response;
  try {
    response = await fetch(`${ROAD_API}${path}`, init);
  } catch (error) {
    throw new Error(`Server not reachable: ${error.message}`, { cause: error });
  }
  const text = await response.text();
  if (!response.ok) {
    let detail = text;
    if (/<html/i.test(detail)) detail = detail.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    detail = detail.trim().slice(0, 300);
    if (response.status === 404 && !detail) detail = 'this part of the server is not installed yet';
    throw new Error(`${method} ${path}: ${response.status}${detail ? ` - ${detail}` : ''}`);
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export const POINT_TYPES = [
  { key: 'camera', label: 'Camera', color: '#d32f2f' },
  { key: 'police', label: 'Police', color: '#1565c0' },
  { key: 'breaker', label: 'Speed breaker', color: '#f9a825' },
  { key: 'school', label: 'School', color: '#7b1fa2' },
  { key: 'hospital', label: 'Hospital', color: '#00897b' },
  { key: 'toll', label: 'Toll plaza', color: '#5d4037' },
  { key: 'railway', label: 'Railway crossing', color: '#455a64' },
  { key: 'danger', label: 'Danger', color: '#e65100' },
  { key: 'slow', label: 'Slow / lower limit', color: '#c2185b' },
  { key: 'closure', label: 'Road closed', color: '#212121' },
  { key: 'fog', label: 'Fog', color: '#78909c' },
  { key: 'jam', label: 'Jam', color: '#8d6e63' },
];

export const typeColor = (type) => POINT_TYPES.find((t) => t.key === type)?.color || '#607d8b';

export const typeLabel = (type) => POINT_TYPES.find((t) => t.key === type)?.label || type;

export const CITIES = [
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Karachi',
  'Gujranwala',
  'Gujrat',
  'Sheikhupura',
  'Sialkot',
  'Faisalabad',
  'Rahim Yar Khan',
  'Sahiwal',
  'Sargodha',
  'Motorway',
];

export const DRIVER_FEATURES = [
  ['camera', 'Camera alerts'],
  ['cameraSpeed', 'Speed near camera'],
  ['roadLimit', 'Road speed limit'],
  ['motorway', 'Motorway'],
  ['police', 'Police reports'],
  ['rush', 'Rush / traffic ahead'],
  ['route', 'Other route'],
  ['usualTrip', 'Usual trip'],
  ['seatBelt', 'Seat belt'],
  ['newCity', 'New city'],
  ['school', 'School zone'],
  ['breaker', 'Speed breaker'],
  ['toll', 'Toll plaza'],
  ['railway', 'Railway crossing'],
  ['danger', 'Danger'],
  ['fog', 'Fog'],
  ['closure', 'Road closed'],
  ['longDrive', 'Long drive (rest)'],
  ['harsh', 'Harsh driving'],
];

export const OWNER_FEATURES = [
  ['night', 'Night driving'],
  ['maintenance', 'Maintenance'],
  ['documents', 'Documents'],
  ['dailySummary', 'Daily summary'],
];

export const ROAD_TYPES = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
];

export const formatTime = (ms) => (ms ? new Date(ms).toLocaleString() : '');
