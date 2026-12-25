// Roles: administrator (server owner), dealer (a manager: can create customer accounts) and customer.
export const isAdmin = (user) => Boolean(user?.administrator);
export const isDealer = (user) => Boolean(user && !user.administrator && Number(user.userLimit || 0) !== 0);
export const isManager = (user) => isAdmin(user) || isDealer(user);
// dealer chain: may this account make dealers (sub-dealers) / let its customers have sub-customers
export const canCreateDealers = (user) => isAdmin(user) || Boolean(user?.attributes?.['xm.rights.subDealers']);
export const canGiveSubCustomers = (user) =>
  isAdmin(user) || (isManager(user) && user?.attributes?.['xm.rights.subCustomers'] !== false);
export const roleName = (user) => (isAdmin(user) ? 'Administrator' : isDealer(user) ? 'Dealer' : 'Customer');

// What a customer may see and do; set by their dealer (customer screen → Rights). Dealers and the
// administrator may do everything. Stored on the customer: deviceLimit, deviceReadonly, limitCommands,
// disableReports and the user attributes xm.rights.hide, xm.rights.commandGroups, xm.rights.noFuelCut.
export const APP_FEATURES = [
  { key: 'playback', label: 'Playback, trips and reports' },
  { key: 'geofences', label: 'Geofences' },
  { key: 'share', label: 'Share live location' },
  { key: 'navigate', label: 'Navigate to the vehicle' },
];

const list = (value) => new Set(String(value || '').split(',').map((v) => v.trim()).filter(Boolean));

export function rightsOf(user) {
  const manager = isManager(user);
  const a = user?.attributes || {};
  const hidden = manager ? new Set() : list(a['xm.rights.hide']);
  if (!manager && user?.disableReports) hidden.add('playback');
  return {
    manager,
    can: (feature) => !hidden.has(feature),
    commands: manager || !user?.limitCommands,
    fuelCut: manager || !a['xm.rights.noFuelCut'],
    commandGroup: (category) => manager || !list(a['xm.rights.commandGroups']).has(category),
    addTrackers: manager || Number(user?.deviceLimit || 0) !== 0,
    editVehicles: manager || (!user?.deviceReadonly && !user?.readonly),
  };
}
