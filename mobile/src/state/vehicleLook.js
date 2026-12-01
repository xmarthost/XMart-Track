import { iconColors, vehicleImages, vehicleTypes } from '../map/vehicleIcons';

// Which icon a vehicle shows: its type (device attribute xm.icon, default car) in the colour of its state.
export const ICON_KEY = 'xm.icon';
export const ICON_COLOR_KEY = 'xm.iconColor';
export const STATUS_COLOR = 'status';

const stateColor = { moving: 'green', idle: 'orange', static: 'blue', offline: 'red', inactive: 'gray' };
export const fixedColors = Object.keys(iconColors).filter((c) => c !== 'gray');

export function vehicleIcon(device, state) {
  const type = vehicleTypes.some((t) => t.key === device?.attributes?.[ICON_KEY]) ? device.attributes[ICON_KEY] : 'sedan';
  // the colour always shows the state, the same for every customer: green moving, orange idle,
  // blue static, red offline, grey never connected (an old own colour, xm.iconColor, is ignored)
  const color = stateColor[state] || 'gray';
  return { key: `${type}-${color}`, image: vehicleImages[`${type}-${color}`], opacity: 1 };
}

export { iconColors, vehicleImages, vehicleTypes };
