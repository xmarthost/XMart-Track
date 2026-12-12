// Vehicle types of the new website design: each vehicle can be shown as a car, SUV, pickup, van, bus,
// truck, bike, scooty, rickshaw, tractor or ambulance. The type is the device "category", so it is the
// same on every screen and for every user who sees the vehicle. Icons are drawn from above (front at
// the top) so the map can turn them with the vehicle's direction; the body has the state colour.

export const VEHICLE_TYPES = [
  { key: 'car', label: 'Car' },
  { key: 'offroad', label: 'SUV / Jeep' },
  { key: 'pickup', label: 'Pickup' },
  { key: 'van', label: 'Van / Hiace' },
  { key: 'bus', label: 'Bus / Coaster' },
  { key: 'truck', label: 'Truck' },
  { key: 'motorcycle', label: 'Bike' },
  { key: 'scooter', label: 'Scooty' },
  { key: 'rickshaw', label: 'Rickshaw' },
  { key: 'tractor', label: 'Tractor' },
  { key: 'ambulance', label: 'Ambulance' },
];

const KEYS = VEHICLE_TYPES.map((it) => it.key);

export const vehicleTypeOf = (device) => {
  const category = device?.category;
  if (KEYS.includes(category)) return category;
  if (category === 'bicycle') return 'motorcycle';
  if (category === 'trolleybus') return 'bus';
  if (category === 'camper') return 'van';
  return 'car';
};

export const vehicleTypeLabel = (key) => VEHICLE_TYPES.find((it) => it.key === key)?.label || 'Car';

// the same colours as the rest of XMart Track: [light, dark]
export const stateShades = {
  moving: ['#22C55E', '#15803D'],
  idle: ['#FBBF24', '#B45309'],
  static: ['#3B82F6', '#1D4ED8'],
  offline: ['#EF4444', '#991B1B'],
  inactive: ['#94A3B8', '#475569'],
};

const glass = `<linearGradient id='g' x1='0' x2='0' y1='0' y2='1'><stop offset='0' stop-color='#1e293b'/><stop offset='1' stop-color='#475569'/></linearGradient>`;
const body = (light, dark) =>
  `<linearGradient id='b' x1='0' x2='1' y1='0' y2='0'><stop offset='0' stop-color='${dark}'/><stop offset='0.5' stop-color='${light}'/><stop offset='1' stop-color='${dark}'/></linearGradient>`;
const shadow = (rx = 11) =>
  `<ellipse cx='24' cy='44.5' rx='${rx}' ry='2.4' fill='rgba(0,0,0,0.22)'/>`;
const wheel = (x, y, w = 3, h = 6) =>
  `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='1.2' fill='#111827'/>`;
const lights = (y, left, right, color = '#fef9c3', w = 4.2) =>
  `<rect x='${left}' y='${y}' width='${w}' height='2.2' rx='1' fill='${color}'/><rect x='${right}' y='${y}' width='${w}' height='2.2' rx='1' fill='${color}'/>`;

const drawings = {
  car: (l, d) => `${shadow()}
${wheel(11.2, 12)}${wheel(33.8, 12)}${wheel(11.2, 31)}${wheel(33.8, 31)}
<path d='M24 3.5 C30.5 3.5 34 6.5 34 12 L34 37 C34 41.5 31 44 24 44 C17 44 14 41.5 14 37 L14 12 C14 6.5 17.5 3.5 24 3.5 Z' fill='url(#b)' stroke='#fff' stroke-width='1.6'/>
<path d='M16.8 15.5 Q24 11.5 31.2 15.5 L29.6 21.5 Q24 19.8 18.4 21.5 Z' fill='url(#g)'/>
<rect x='18.3' y='22.4' width='11.4' height='9.6' rx='2' fill='${d}' opacity='0.55'/>
<path d='M18.4 33 Q24 34.8 29.6 33 L30.6 38.4 Q24 40.2 17.4 38.4 Z' fill='url(#g)' opacity='0.9'/>
${lights(5.4, 16.3, 27.5)}${lights(41.2, 16.8, 27.6, '#f87171', 3.6)}`,

  offroad: (l, d) => `${shadow(12)}
${wheel(10.4, 10.5, 3.4, 7)}${wheel(34.2, 10.5, 3.4, 7)}${wheel(10.4, 31, 3.4, 7)}${wheel(34.2, 31, 3.4, 7)}
<rect x='12.6' y='3.5' width='22.8' height='40.5' rx='5' fill='url(#b)' stroke='#fff' stroke-width='1.6'/>
<path d='M15.4 13 L32.6 13 L31 19.6 L17 19.6 Z' fill='url(#g)'/>
<rect x='16.2' y='20.6' width='15.6' height='15' rx='1.6' fill='${d}' opacity='0.5'/>
<rect x='16.6' y='22' width='1.3' height='12.2' fill='#e2e8f0' opacity='0.9'/><rect x='30.1' y='22' width='1.3' height='12.2' fill='#e2e8f0' opacity='0.9'/>
<rect x='16.4' y='37' width='15.2' height='4.2' rx='1.2' fill='url(#g)' opacity='0.9'/>
${lights(5, 15, 28.8)}${lights(41.8, 15.4, 29.2, '#f87171', 3.4)}`,

  pickup: (l, d) => `${shadow(11.5)}
${wheel(10.8, 10.5, 3.2, 6.6)}${wheel(34, 10.5, 3.2, 6.6)}${wheel(10.8, 32, 3.2, 6.6)}${wheel(34, 32, 3.2, 6.6)}
<rect x='13' y='3.5' width='22' height='22' rx='5' fill='url(#b)' stroke='#fff' stroke-width='1.6'/>
<path d='M15.8 12 L32.2 12 L30.8 17.4 L17.2 17.4 Z' fill='url(#g)'/>
<rect x='16.8' y='18.4' width='14.4' height='5.4' rx='1.4' fill='${d}' opacity='0.55'/>
<rect x='13' y='24.6' width='22' height='19.4' rx='2.4' fill='${d}' stroke='#fff' stroke-width='1.6'/>
<rect x='15.6' y='27' width='16.8' height='14.6' rx='1' fill='#334155'/>
<rect x='15.6' y='31.4' width='16.8' height='0.9' fill='#64748b'/><rect x='15.6' y='36' width='16.8' height='0.9' fill='#64748b'/>
${lights(5, 15.4, 28.6)}${lights(42, 15.4, 29, '#f87171', 3.4)}`,

  van: (l, d) => `${shadow(11.5)}
${wheel(10.6, 9, 3.2, 6.4)}${wheel(34.2, 9, 3.2, 6.4)}${wheel(10.6, 33, 3.2, 6.4)}${wheel(34.2, 33, 3.2, 6.4)}
<path d='M17 3 L31 3 C34 3 35.6 5 35.6 8 L35.6 41 C35.6 43 34.4 44.4 32 44.4 L16 44.4 C13.6 44.4 12.4 43 12.4 41 L12.4 8 C12.4 5 14 3 17 3 Z' fill='url(#b)' stroke='#fff' stroke-width='1.6'/>
<path d='M14.8 8 Q24 5.4 33.2 8 L32.4 13 Q24 11.2 15.6 13 Z' fill='url(#g)'/>
<rect x='15.4' y='15' width='17.2' height='26' rx='1.8' fill='${l}' stroke='${d}' stroke-width='0.8' opacity='0.85'/>
<rect x='17' y='19' width='14' height='1' fill='${d}' opacity='0.6'/><rect x='17' y='26' width='14' height='1' fill='${d}' opacity='0.6'/><rect x='17' y='33' width='14' height='1' fill='${d}' opacity='0.6'/>
${lights(3.8, 15, 28.8)}`,

  bus: (l, d) => `<ellipse cx='24' cy='46' rx='10' ry='1.8' fill='rgba(0,0,0,0.22)'/>
${wheel(12.2, 7, 2.6, 6)}${wheel(33.2, 7, 2.6, 6)}${wheel(12.2, 34, 2.6, 6)}${wheel(33.2, 34, 2.6, 6)}
<rect x='14' y='1.4' width='20' height='44.6' rx='3.4' fill='url(#b)' stroke='#fff' stroke-width='1.6'/>
<path d='M15.8 3.6 L32.2 3.6 L32.2 8 L15.8 8 Z' fill='url(#g)'/>
<rect x='17.2' y='10' width='13.6' height='33.6' rx='1.4' fill='#f8fafc' opacity='0.9'/>
<rect x='19' y='12.4' width='10' height='4' rx='0.8' fill='${d}' opacity='0.7'/><rect x='19' y='20.4' width='10' height='4' rx='0.8' fill='${d}' opacity='0.7'/>
<rect x='19' y='28.4' width='10' height='4' rx='0.8' fill='${d}' opacity='0.7'/><rect x='19' y='36.4' width='10' height='4' rx='0.8' fill='${d}' opacity='0.7'/>
${lights(1.9, 16, 28.4, '#fef9c3', 3.6)}`,

  truck: (l, d) => `<ellipse cx='24' cy='46' rx='10.5' ry='1.8' fill='rgba(0,0,0,0.22)'/>
${wheel(11.4, 7, 2.8, 5.6)}${wheel(33.8, 7, 2.8, 5.6)}${wheel(11.4, 30, 2.8, 5.4)}${wheel(33.8, 30, 2.8, 5.4)}${wheel(11.4, 37.4, 2.8, 5.4)}${wheel(33.8, 37.4, 2.8, 5.4)}
<rect x='14' y='1.6' width='20' height='12.6' rx='3.6' fill='url(#b)' stroke='#fff' stroke-width='1.6'/>
<path d='M16 4.2 L32 4.2 L31 8.6 L17 8.6 Z' fill='url(#g)'/>
<rect x='13.4' y='15.4' width='21.2' height='30.6' rx='1.6' fill='#e2e8f0' stroke='${d}' stroke-width='1.8'/>
<rect x='15.4' y='17.6' width='17.2' height='26.2' rx='0.8' fill='none' stroke='#94a3b8' stroke-width='0.8'/>
<rect x='13.4' y='15.4' width='21.2' height='3.2' fill='${l}'/>
${lights(2.2, 16, 28.4, '#fef9c3', 3.6)}`,

  motorcycle: (l, d) => `<ellipse cx='24' cy='44' rx='5' ry='2' fill='rgba(0,0,0,0.22)'/>
<rect x='22.6' y='2.6' width='2.8' height='9' rx='1.3' fill='#111827'/>
<rect x='22.6' y='34' width='2.8' height='9.6' rx='1.3' fill='#111827'/>
<rect x='15' y='10.4' width='18' height='2.2' rx='1.1' fill='#334155'/>
<path d='M24 9 C27 9 28.6 12 28.4 16 L27.6 34 C27.4 37 26 38.4 24 38.4 C22 38.4 20.6 37 20.4 34 L19.6 16 C19.4 12 21 9 24 9 Z' fill='url(#b)' stroke='#fff' stroke-width='1.4'/>
<circle cx='24' cy='23' r='5.4' fill='${d}' stroke='#fff' stroke-width='1.4'/><circle cx='24' cy='22.2' r='2.6' fill='url(#g)'/>
<rect x='22.4' y='3.4' width='3.2' height='1.8' rx='0.9' fill='#fef9c3'/>`,

  scooter: (l, d) => `<ellipse cx='24' cy='43.6' rx='5.4' ry='2' fill='rgba(0,0,0,0.22)'/>
<rect x='22.6' y='3' width='2.8' height='8' rx='1.3' fill='#111827'/>
<rect x='22.6' y='35' width='2.8' height='8.4' rx='1.3' fill='#111827'/>
<rect x='16.4' y='9.6' width='15.2' height='2.2' rx='1.1' fill='#334155'/>
<path d='M24 7.4 C27.6 7.4 29.6 10 29.4 13.6 L29.4 36 C29.4 39 27.4 40.6 24 40.6 C20.6 40.6 18.6 39 18.6 36 L18.6 13.6 C18.4 10 20.4 7.4 24 7.4 Z' fill='url(#b)' stroke='#fff' stroke-width='1.4'/>
<rect x='20.6' y='15' width='6.8' height='9' rx='1.6' fill='#e2e8f0' opacity='0.85'/>
<circle cx='24' cy='29.4' r='4.8' fill='${d}' stroke='#fff' stroke-width='1.3'/><circle cx='24' cy='28.8' r='2.3' fill='url(#g)'/>
<rect x='22.4' y='4' width='3.2' height='1.8' rx='0.9' fill='#fef9c3'/>`,

  rickshaw: () => `${shadow(10)}
<rect x='22.4' y='3.4' width='3.2' height='7' rx='1.4' fill='#111827'/>
${wheel(11.8, 32, 3.2, 7)}${wheel(33, 32, 3.2, 7)}
<path d='M24 6 C27 6 29 8 29.4 11 L34.6 26 L34.6 41 C34.6 43 33.4 44 31.4 44 L16.6 44 C14.6 44 13.4 43 13.4 41 L13.4 26 L18.6 11 C19 8 21 6 24 6 Z' fill='#facc15' stroke='#fff' stroke-width='1.4'/>
<path d='M15.4 20 L32.6 20 L33.2 42 L14.8 42 Z' fill='url(#b)'/>
<path d='M19.6 12.6 Q24 10.8 28.4 12.6 L29.6 17.6 Q24 16.2 18.4 17.6 Z' fill='url(#g)'/>
<rect x='17' y='24' width='14' height='1' fill='#fff' opacity='0.6'/><rect x='17' y='31' width='14' height='1' fill='#fff' opacity='0.6'/>
<rect x='22.4' y='6.6' width='3.2' height='1.6' rx='0.8' fill='#fef9c3'/>`,

  tractor: (l, d) => `${shadow(13)}
${wheel(15.4, 4, 3, 7)}${wheel(29.6, 4, 3, 7)}
<rect x='8.6' y='27' width='6.4' height='15' rx='2.4' fill='#111827'/><rect x='33' y='27' width='6.4' height='15' rx='2.4' fill='#111827'/>
<rect x='9.6' y='28.6' width='4.4' height='1.2' fill='#374151'/><rect x='9.6' y='32' width='4.4' height='1.2' fill='#374151'/><rect x='9.6' y='35.4' width='4.4' height='1.2' fill='#374151'/><rect x='9.6' y='38.8' width='4.4' height='1.2' fill='#374151'/>
<rect x='34' y='28.6' width='4.4' height='1.2' fill='#374151'/><rect x='34' y='32' width='4.4' height='1.2' fill='#374151'/><rect x='34' y='35.4' width='4.4' height='1.2' fill='#374151'/><rect x='34' y='38.8' width='4.4' height='1.2' fill='#374151'/>
<path d='M19.6 2.4 L28.4 2.4 C29.6 2.4 30.4 3.2 30.4 4.4 L30.4 22 L17.6 22 L17.6 4.4 C17.6 3.2 18.4 2.4 19.6 2.4 Z' fill='url(#b)' stroke='#fff' stroke-width='1.4'/>
<rect x='20.4' y='5' width='7.2' height='1' fill='${d}'/><rect x='20.4' y='8' width='7.2' height='1' fill='${d}'/>
<rect x='15.4' y='21' width='17.2' height='20' rx='3' fill='url(#b)' stroke='#fff' stroke-width='1.4'/>
<rect x='18' y='24' width='12' height='10.6' rx='1.6' fill='url(#g)' opacity='0.9'/>
<circle cx='24' cy='37.4' r='2.4' fill='#111827'/>
<rect x='22.4' y='0.6' width='3.2' height='2.4' rx='1' fill='#475569'/>`,

  ambulance: (l, d) => `${shadow(11.5)}
${wheel(10.6, 9, 3.2, 6.4)}${wheel(34.2, 9, 3.2, 6.4)}${wheel(10.6, 33, 3.2, 6.4)}${wheel(34.2, 33, 3.2, 6.4)}
<path d='M17 3 L31 3 C34 3 35.6 5 35.6 8 L35.6 41 C35.6 43 34.4 44.4 32 44.4 L16 44.4 C13.6 44.4 12.4 43 12.4 41 L12.4 8 C12.4 5 14 3 17 3 Z' fill='#f8fafc' stroke='${d}' stroke-width='2'/>
<path d='M14.8 8 Q24 5.4 33.2 8 L32.4 13 Q24 11.2 15.6 13 Z' fill='url(#g)'/>
<rect x='14.2' y='14.2' width='19.6' height='3.4' rx='1' fill='url(#b)'/>
<rect x='21.6' y='22' width='4.8' height='14' rx='0.6' fill='#dc2626'/><rect x='17' y='26.6' width='14' height='4.8' rx='0.6' fill='#dc2626'/>
<rect x='13.6' y='39' width='20.8' height='3' rx='1' fill='url(#b)'/>
${lights(3.8, 15, 28.8)}`,
};

const svgSource = (type, state) => {
  const [light, dark] = stateShades[state] || stateShades.inactive;
  const draw = drawings[type] || drawings.car;
  return `<svg xmlns='http://www.w3.org/2000/svg' width='SIZE' height='SIZE' viewBox='0 0 48 48'><defs>${body(light, dark)}${glass}</defs>${draw(light, dark)}</svg>`;
};

// data: URL of the icon; size in screen pixels (drawn at the screen's pixel density)
const urls = new Map();
export const vehicleIconUrl = (type, state, size = 48, density = window.devicePixelRatio || 1) => {
  const px = Math.round(size * density);
  const key = `${type}:${state}:${px}`;
  if (!urls.has(key)) {
    urls.set(
      key,
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgSource(type, state).replaceAll('SIZE', px))}`,
    );
  }
  return urls.get(key);
};

export const vehicleImageKey = (type, state) => `xmv-${type}-${state}`;
