import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import PeopleIcon from '@mui/icons-material/People';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import WifiIcon from '@mui/icons-material/Wifi';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import HourglassBottomIcon from '@mui/icons-material/HourglassBottom';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import SearchIcon from '@mui/icons-material/Search';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import MapIcon from '@mui/icons-material/Map';
import EventIcon from '@mui/icons-material/Event';
import EditIcon from '@mui/icons-material/Edit';
import PersonIcon from '@mui/icons-material/Person';
import RefreshIcon from '@mui/icons-material/Refresh';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import SmsIcon from '@mui/icons-material/Sms';
import { useAsyncTask, useCatch } from '../reactHelper';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { devicesActions, sessionActions } from '../store';
import { useAdministrator } from '../common/util/permissions';
import { findModel, setupFor } from '../common/components/xmart/trackerSetup';
import ModelAutocomplete from '../common/components/xmart/ModelAutocomplete';

// Dealer portal (web): customers, vehicles, expiries and quick access to every vehicle.
// Expiry belongs to the vehicle, not the account: an expired vehicle turns red and stops updating,
// the customer's other vehicles keep working.

const SOON_DAYS = 30;
const daysLeft = (time) =>
  time ? Math.ceil((new Date(time).getTime() - Date.now()) / 864e5) : null;
const expiryState = (time) => {
  const days = daysLeft(time);
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days <= SOON_DAYS) return 'soon';
  return 'ok';
};
const expiryChip = (time) => {
  const state = expiryState(time);
  if (state === 'none') return <Chip size="small" label="No expiry" variant="outlined" />;
  const date = dayjs(time).format('DD MMM YYYY');
  if (state === 'expired') return <Chip size="small" color="error" label={`Expired ${date}`} />;
  if (state === 'soon')
    return <Chip size="small" color="warning" label={`${daysLeft(time)} days • ${date}`} />;
  return <Chip size="small" color="success" variant="outlined" label={date} />;
};

const useStyles = makeStyles()((theme) => ({
  page: { flex: 1, overflow: 'auto', backgroundColor: theme.palette.background.default },
  inner: {
    maxWidth: 1400,
    margin: '0 auto',
    padding: theme.spacing(3),
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2.5),
  },
  hero: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(2),
    padding: theme.spacing(3),
    borderRadius: 16,
    color: '#FFF',
    background: 'linear-gradient(120deg, #0A4A55 0%, #007080 60%, #0EA5A4 100%)',
  },
  heroTitle: { fontSize: '1.6rem', fontWeight: 800 },
  heroSub: { opacity: 0.85 },
  tiles: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
    gap: theme.spacing(2),
  },
  tile: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    padding: theme.spacing(2),
    borderRadius: 14,
    cursor: 'pointer',
    transition: 'transform 120ms, box-shadow 120ms',
    '&:hover': { transform: 'translateY(-2px)', boxShadow: theme.shadows[4] },
  },
  tileIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#FFF',
  },
  tileValue: { fontSize: '1.8rem', fontWeight: 800, lineHeight: 1.1 },
  card: { borderRadius: 14, overflow: 'hidden' },
  cardHead: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    padding: theme.spacing(1.5, 2),
  },
  grow: { flex: 1 },
  name: { fontWeight: 700 },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
    paddingTop: theme.spacing(1),
  },
  quick: { display: 'flex', flexWrap: 'wrap', gap: theme.spacing(1) },
  code: {
    fontFamily: 'monospace',
    fontWeight: 700,
    background: theme.palette.action.hover,
    padding: theme.spacing(1, 1.5),
    borderRadius: 8,
  },
}));

const ExpiryDialog = ({ vehicle, onClose, onSaved }) => {
  const { classes } = useStyles();
  const [date, setDate] = useState(
    vehicle?.expirationTime ? dayjs(vehicle.expirationTime).format('YYYY-MM-DD') : '',
  );
  const base = () => {
    const current = vehicle?.expirationTime ? dayjs(vehicle.expirationTime) : null;
    return current && current.isAfter(dayjs()) ? current : dayjs();
  };
  const save = useCatch(async () => {
    const response = await fetchOrThrow(`api/devices/${vehicle.id}`);
    const device = await response.json();
    device.expirationTime = date ? dayjs(date).endOf('day').toISOString() : null;
    await fetchOrThrow(`api/devices/${vehicle.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(device),
    });
    onSaved();
  });
  if (!vehicle) return null;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{`Expiry – ${vehicle.name}`}</DialogTitle>
      <DialogContent>
        <div className={classes.form}>
          <Typography variant="body2" color="textSecondary">
            When this date passes the vehicle turns red, shows &quot;Expired&quot; and stops
            updating. The customer&apos;s other vehicles keep working.
          </Typography>
          <div className={classes.quick}>
            {[
              ['+1 month', 1, 'month'],
              ['+3 months', 3, 'month'],
              ['+6 months', 6, 'month'],
              ['+1 year', 1, 'year'],
              ['+2 years', 2, 'year'],
            ].map(([label, n, unit]) => (
              <Chip
                key={label}
                label={label}
                onClick={() => setDate(base().add(n, unit).format('YYYY-MM-DD'))}
              />
            ))}
            <Chip label="No expiry" variant="outlined" onClick={() => setDate('')} />
          </div>
          <TextField
            type="date"
            label="Custom expiry date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
          />
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const CustomerDialog = ({ open, onClose, onSaved }) => {
  const { classes } = useStyles();
  const [values, setValues] = useState({ name: '', email: '', phone: '', password: '' });
  const save = useCatch(async () => {
    await fetchOrThrow('api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...values,
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        deviceLimit: 0,
        userLimit: 0,
      }),
    });
    setValues({ name: '', email: '', phone: '', password: '' });
    onSaved();
  });
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>New customer</DialogTitle>
      <DialogContent>
        <div className={classes.form}>
          <TextField label="Name" value={values.name} onChange={set('name')} autoFocus />
          <TextField
            label="Login: username, phone or email"
            value={values.email}
            onChange={set('email')}
            helperText="The customer signs in to the app with this"
          />
          <TextField label="Contact phone" value={values.phone} onChange={set('phone')} />
          <TextField
            label="Password"
            type="password"
            value={values.password}
            onChange={set('password')}
            helperText="At least 6 characters"
          />
          <Typography variant="caption" color="textSecondary">
            The account never expires. Expiry is set on each vehicle.
          </Typography>
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!values.name.trim() || !values.email.trim() || values.password.length < 6}
          onClick={save}
        >
          Create
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const VehicleDialog = ({ open, customers, onClose, onSaved }) => {
  const { classes } = useStyles();
  const host =
    useSelector((state) => state.session.server.attributes?.['xm.deviceHost']) ||
    window.location.hostname;
  const blank = {
    name: '',
    uniqueId: '',
    phone: '',
    model: 'WanWay G19S',
    customerId: '',
    expiry: dayjs().add(1, 'year').format('YYYY-MM-DD'),
  };
  const [values, setValues] = useState(blank);
  const [done, setDone] = useState(null);
  const model = findModel(values.model) || findModel('WanWay G19S');
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });
  const save = useCatch(async () => {
    const response = await fetchOrThrow('api/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: values.name.trim() || `Car ${values.uniqueId.trim().slice(-4)}`,
        uniqueId: values.uniqueId.trim(),
        phone: values.phone.trim() || null,
        model: model.name,
        expirationTime: values.expiry ? dayjs(values.expiry).endOf('day').toISOString() : null,
      }),
    });
    const device = await response.json();
    if (values.customerId) {
      await fetchOrThrow('api/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: Number(values.customerId), deviceId: device.id }),
      });
    }
    setDone({ device, setup: setupFor(model, host) });
    onSaved();
  });
  const close = () => {
    setValues(blank);
    setDone(null);
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>{done ? `${done.device.name} added` : 'Add a vehicle'}</DialogTitle>
      <DialogContent>
        {done ? (
          <div className={classes.form}>
            <Alert severity="success">
              Send these SMS from your phone to the SIM inside the tracker.
            </Alert>
            <Typography variant="body2">{`Server ${host}, port ${done.setup.ports.map((p) => p.port).join(' / ') || '-'}`}</Typography>
            {done.setup.steps.map((step, index) => (
              <div key={step.label}>
                <Typography variant="body2">{`${index + 1}. ${step.label}`}</Typography>
                <div className={classes.code}>{step.command}</div>
              </div>
            ))}
            {done.setup.note && <Alert severity="warning">{done.setup.note}</Alert>}
          </div>
        ) : (
          <div className={classes.form}>
            <TextField
              label="Vehicle name"
              value={values.name}
              onChange={set('name')}
              placeholder="LEA-19-961"
              autoFocus
            />
            <TextField
              label="IMEI / tracker ID"
              value={values.uniqueId}
              onChange={set('uniqueId')}
              helperText="Printed on the tracker label"
            />
            <TextField label="Tracker SIM number" value={values.phone} onChange={set('phone')} />
            <ModelAutocomplete
              value={values.model}
              onChange={(name) => setValues({ ...values, model: name })}
            />
            <TextField
              select
              label="Customer"
              value={values.customerId}
              onChange={set('customerId')}
              helperText="Leave empty to keep it on your account and assign later"
            >
              <MenuItem value="">On my account (assign later)</MenuItem>
              {customers.map((c) => (
                <MenuItem key={c.id} value={c.id}>{`${c.name} (${c.email})`}</MenuItem>
              ))}
            </TextField>
            <TextField
              type="date"
              label="Expiry date"
              value={values.expiry}
              onChange={set('expiry')}
              InputLabelProps={{ shrink: true }}
              helperText="Empty = no expiry. Can be changed any time."
            />
          </div>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>{done ? 'Done' : 'Cancel'}</Button>
        {!done && (
          <Button
            variant="contained"
            disabled={!/^[0-9A-Za-z]{6,20}$/.test(values.uniqueId.trim())}
            onClick={save}
          >
            Add vehicle
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

const AssignDialog = ({ vehicle, customers, onClose, onSaved }) => {
  const { classes } = useStyles();
  const [customerId, setCustomerId] = useState('');
  const change = useCatch(async (id, add) => {
    await fetchOrThrow('api/permissions', {
      method: add ? 'POST' : 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: Number(id), deviceId: vehicle.id }),
    });
    setCustomerId('');
    onSaved();
  });
  if (!vehicle) return null;
  const assigned = customers.filter((c) => vehicle.customerIds.includes(c.id));
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{`Customer – ${vehicle.name}`}</DialogTitle>
      <DialogContent>
        <div className={classes.form}>
          {assigned.length === 0 && (
            <Typography color="textSecondary">Not given to a customer yet.</Typography>
          )}
          {assigned.map((c) => (
            <Box key={c.id} display="flex" alignItems="center" gap={1}>
              <PersonIcon color="primary" />
              <Typography className={classes.grow}>{`${c.name} (${c.email})`}</Typography>
              <Tooltip title="Take the vehicle off this customer">
                <IconButton color="error" onClick={() => change(c.id, false)}>
                  <LinkOffIcon />
                </IconButton>
              </Tooltip>
            </Box>
          ))}
          <TextField
            select
            label="Give to customer"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          >
            {customers
              .filter((c) => !vehicle.customerIds.includes(c.id))
              .map((c) => (
                <MenuItem key={c.id} value={c.id}>{`${c.name} (${c.email})`}</MenuItem>
              ))}
          </TextField>
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button variant="contained" disabled={!customerId} onClick={() => change(customerId, true)}>
          Assign
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// Rights of one customer: what the customer may see and do (app and website). Stored on the account:
// deviceLimit, deviceReadonly, limitCommands, disableReports, disabled and the attributes xm.rights.*.
const COMMAND_GROUPS = [
  ['engine', 'Fuel / engine control'],
  ['protection', 'Arm, alarms and protection'],
  ['upload', 'Upload interval'],
  ['numbers', 'SOS and phone numbers'],
  ['info', 'Status, location and device'],
  ['custom', 'Custom command'],
];
const APP_FEATURES = [
  ['geofences', 'Geofences'],
  ['share', 'Share live location'],
  ['alerts', 'SMS alerts settings'],
  ['navigate', 'Navigate to the vehicle'],
];
const listOf = (value) =>
  new Set(
    String(value || '')
      .split(',')
      .filter(Boolean),
  );

const RightRow = ({ label, checked, onChange, indent }) => (
  <FormControlLabel
    sx={{ display: 'flex', ml: indent ? 3 : 0 }}
    control={<Switch checked={checked} onChange={(e) => onChange(e.target.checked)} />}
    label={label}
  />
);

const RightsDialog = ({ customer, onClose, onSaved }) => {
  const [account, setAccount] = useState(null);
  useAsyncTask(
    async ({ signal }) => {
      if (!customer) return;
      const response = await fetchOrThrow(`api/users/${customer.id}`, { signal });
      setAccount(await response.json());
    },
    [customer?.id],
  );
  if (!customer) return null;
  const attrs = account?.attributes || {};
  const hiddenGroups = listOf(attrs['xm.rights.commandGroups']);
  const hiddenFeatures = listOf(attrs['xm.rights.hide']);
  const set = (changes) => setAccount({ ...account, ...changes });
  const setAttr = (key, value, extra = {}) => {
    const attributes = { ...attrs };
    if (value === undefined || value === '' || value === false) delete attributes[key];
    else attributes[key] = value;
    setAccount({ ...account, ...extra, attributes });
  };
  const toggleList = (key, current, item, on, extra) => {
    const next = new Set(current);
    if (on) next.delete(item);
    else next.add(item);
    setAttr(key, [...next].join(','), extra);
  };
  const save = async () => {
    await fetchOrThrow(`api/users/${account.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(account),
    });
    onSaved();
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{`Rights – ${customer.name}`}</DialogTitle>
      <DialogContent>
        {!account ? (
          <Typography color="textSecondary">Loading…</Typography>
        ) : (
          <>
            <Typography variant="subtitle2" sx={{ mt: 1 }}>
              Account
            </Typography>
            <RightRow
              label="Account active"
              checked={!account.disabled}
              onChange={(on) => set({ disabled: !on })}
            />
            <RightRow
              label={
                account.userLimit !== 0
                  ? 'Alert SMS for this dealer and all their customers'
                  : 'Alert SMS (SMS gateway)'
              }
              checked={!attrs['xm.rights.noSms']}
              onChange={(on) => setAttr('xm.rights.noSms', !on)}
            />
            <RightRow
              label="Can add trackers himself"
              checked={account.deviceLimit !== 0}
              onChange={(on) => set({ deviceLimit: on ? -1 : 0 })}
            />
            <RightRow
              label="Can change vehicle settings (name, icon, numbers)"
              checked={!account.deviceReadonly}
              onChange={(on) => set({ deviceReadonly: !on })}
            />
            <Typography variant="subtitle2" sx={{ mt: 2 }}>
              Commands
            </Typography>
            <RightRow
              label="Can send commands"
              checked={!account.limitCommands}
              onChange={(on) => set({ limitCommands: !on })}
            />
            {!account.limitCommands && (
              <>
                <RightRow
                  indent
                  label="Fuel cut / engine stop"
                  checked={!attrs['xm.rights.noFuelCut']}
                  onChange={(on) => setAttr('xm.rights.noFuelCut', !on)}
                />
                {COMMAND_GROUPS.map(([key, label]) => (
                  <RightRow
                    key={key}
                    indent
                    label={label}
                    checked={!hiddenGroups.has(key)}
                    onChange={(on) => toggleList('xm.rights.commandGroups', hiddenGroups, key, on)}
                  />
                ))}
              </>
            )}
            <Typography variant="subtitle2" sx={{ mt: 2 }}>
              Shown in the customer&apos;s app and website
            </Typography>
            <RightRow
              label="Playback, trips and reports"
              checked={!account.disableReports && !hiddenFeatures.has('playback')}
              onChange={(on) =>
                toggleList('xm.rights.hide', hiddenFeatures, 'playback', on, {
                  disableReports: !on,
                })
              }
            />
            {APP_FEATURES.map(([key, label]) => (
              <RightRow
                key={key}
                label={label}
                checked={!hiddenFeatures.has(key)}
                onChange={(on) => toggleList('xm.rights.hide', hiddenFeatures, key, on)}
              />
            ))}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!account} onClick={save}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const DealerPage = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const admin = useAdministrator();
  const liveDevices = useSelector((state) => state.devices.items);
  const portal = useSelector((state) => state.devices.portal || {});
  const [data, setData] = useState(null);
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState('vehicles');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expiryFor, setExpiryFor] = useState(null);
  const [assignFor, setAssignFor] = useState(null);
  const [newCustomer, setNewCustomer] = useState(false);
  const [newVehicle, setNewVehicle] = useState(false);
  const [rightsFor, setRightsFor] = useState(null);

  useAsyncTask(
    async ({ signal }) => {
      const response = await fetchOrThrow('api/xmart/dealer', {
        headers: { Accept: 'application/json' },
        signal,
      });
      setData(await response.json());
    },
    [version],
  );
  const reload = () => setVersion((v) => v + 1);
  const setDealerSms = useCatch(async (enabled) => {
    setData((d) => ({ ...d, smsOff: !enabled }));
    await fetchOrThrow('api/xmart/dealer/sms', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
  });

  const customers = useMemo(() => (data?.customers || []).filter((c) => !c.dealer), [data]);
  const dealers = useMemo(() => (data?.customers || []).filter((c) => c.dealer), [data]);
  const vehicles = useMemo(
    () =>
      (data?.vehicles || []).map((v) => ({ ...v, status: liveDevices[v.id]?.status || v.status })),
    [data, liveDevices],
  );
  const customerName = (id) => (data?.customers || []).find((c) => c.id === id)?.name;

  const stats = {
    customers: customers.length,
    vehicles: vehicles.length,
    online: vehicles.filter(
      (v) => v.status === 'online' && expiryState(v.expirationTime) !== 'expired',
    ).length,
    soon: vehicles.filter((v) => expiryState(v.expirationTime) === 'soon').length,
    expired: vehicles.filter((v) => expiryState(v.expirationTime) === 'expired').length,
    unassigned: vehicles.filter((v) => v.customerIds.length === 0).length,
  };

  const tiles = [
    [
      'customers',
      'Customers',
      stats.customers,
      '#007080',
      <PeopleIcon key="i" />,
      () => setTab('customers'),
    ],
    [
      'vehicles',
      'Vehicles',
      stats.vehicles,
      '#2563EB',
      <DirectionsCarIcon key="i" />,
      () => {
        setTab('vehicles');
        setFilter('all');
      },
    ],
    [
      'online',
      'Online now',
      stats.online,
      '#16A34A',
      <WifiIcon key="i" />,
      () => {
        setTab('vehicles');
        setFilter('online');
      },
    ],
    [
      'soon',
      `Expiring in ${SOON_DAYS} days`,
      stats.soon,
      '#F59E0B',
      <HourglassBottomIcon key="i" />,
      () => {
        setTab('vehicles');
        setFilter('soon');
      },
    ],
    [
      'expired',
      'Expired',
      stats.expired,
      '#DC2626',
      <EventBusyIcon key="i" />,
      () => {
        setTab('vehicles');
        setFilter('expired');
      },
    ],
    [
      'unassigned',
      'Not given to a customer',
      stats.unassigned,
      '#64748B',
      <LinkOffIcon key="i" />,
      () => {
        setTab('vehicles');
        setFilter('unassigned');
      },
    ],
  ];

  const q = query.trim().toLowerCase();
  const shownVehicles = vehicles
    .filter((v) => {
      if (filter === 'online') return v.status === 'online';
      if (filter === 'soon') return expiryState(v.expirationTime) === 'soon';
      if (filter === 'expired') return expiryState(v.expirationTime) === 'expired';
      if (filter === 'unassigned') return v.customerIds.length === 0;
      return true;
    })
    .filter(
      (v) =>
        !q ||
        `${v.name} ${v.uniqueId} ${v.phone || ''} ${v.customerIds.map(customerName).join(' ')}`
          .toLowerCase()
          .includes(q),
    )
    .sort((a, b) => (daysLeft(a.expirationTime) ?? 1e9) - (daysLeft(b.expirationTime) ?? 1e9));
  const shownCustomers = (tab === 'dealers' ? dealers : customers)
    .filter((c) => !q || `${c.name} ${c.email} ${c.phone || ''}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  // own vehicles open in Monitor as usual; a dealer's / customer's vehicle is shown on its own
  // (not added to this account's list) until "Current customer" is cleared
  const track = useCatch(async (id) => {
    const own = liveDevices[id] && !portal[id];
    if (own) {
      dispatch(devicesActions.setCustomer(null));
    } else {
      const [devicesResponse, positionsResponse] = await Promise.all([
        fetchOrThrow(`api/devices?id=${id}`),
        fetchOrThrow(`api/positions?deviceId=${id}`),
      ]);
      const device = (await devicesResponse.json())[0];
      if (!device) return;
      dispatch(devicesActions.addPortal(device));
      dispatch(sessionActions.updatePositions(await positionsResponse.json()));
      dispatch(
        devicesActions.setCustomer({ userId: 0, name: `Portal: ${device.name}`, deviceIds: [id] }),
      );
    }
    dispatch(devicesActions.selectId(id));
    navigate('/');
  });
  const showCustomer = (c) => {
    dispatch(devicesActions.setCustomer({ userId: c.id, name: c.name, deviceIds: c.deviceIds }));
    navigate('/');
  };
  const nearestExpiry = (c) =>
    c.deviceIds
      .map((id) => vehicles.find((v) => v.id === id)?.expirationTime)
      .filter(Boolean)
      .sort()[0];

  return (
    <div className={classes.page}>
      <div className={classes.inner}>
        <div className={classes.hero}>
          <div className={classes.grow}>
            <div className={classes.heroTitle}>{admin ? 'Admin portal' : 'Dealer portal'}</div>
            <div className={classes.heroSub}>Customers, vehicles and expiries in one place</div>
          </div>
          <Button
            variant="contained"
            color="inherit"
            sx={{ color: '#0A4A55' }}
            startIcon={<PersonAddIcon />}
            onClick={() => setNewCustomer(true)}
          >
            New customer
          </Button>
          <Button
            variant="contained"
            color="inherit"
            sx={{ color: '#0A4A55' }}
            startIcon={<AddCircleIcon />}
            onClick={() => setNewVehicle(true)}
          >
            Add vehicle
          </Button>
          <Tooltip title="Refresh">
            <IconButton sx={{ color: '#FFF' }} onClick={reload}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </div>

        {data && (
          <Paper
            variant="outlined"
            sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}
          >
            <SmsIcon color="primary" />
            {admin ? (
              <>
                <Typography sx={{ flex: 1 }}>
                  {data.smsEnabled
                    ? 'Alert SMS are on for everyone. Switch them off or change the texts customers get:'
                    : 'Alert SMS are switched off for everyone.'}
                </Typography>
                <Button variant="outlined" onClick={() => navigate('/settings/integrations')}>
                  SMS gateway & customer messages
                </Button>
              </>
            ) : (
              <>
                <FormControlLabel
                  sx={{ flex: 1 }}
                  control={
                    <Switch
                      checked={data.smsEnabled && !data.smsBlocked && !data.smsOff}
                      disabled={!data.smsEnabled || data.smsBlocked}
                      onChange={(e) => setDealerSms(e.target.checked)}
                    />
                  }
                  label="Alert SMS for my customers (one customer: Rights → Alert SMS)"
                />
                {(!data.smsEnabled || data.smsBlocked) && (
                  <Typography color="error">Switched off by the admin</Typography>
                )}
              </>
            )}
          </Paper>
        )}
        <div className={classes.tiles}>
          {tiles.map(([key, label, value, color, icon, onClick]) => (
            <Paper key={key} className={classes.tile} onClick={onClick} elevation={1}>
              <div className={classes.tileIcon} style={{ backgroundColor: color }}>
                {icon}
              </div>
              <div>
                <div className={classes.tileValue} style={{ color }}>
                  {data ? value : '…'}
                </div>
                <Typography variant="body2" color="textSecondary">
                  {label}
                </Typography>
              </div>
            </Paper>
          ))}
        </div>

        <Paper className={classes.card} elevation={1}>
          <div className={classes.cardHead}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)}>
              <Tab value="vehicles" label={`Vehicles (${vehicles.length})`} />
              <Tab value="customers" label={`Customers (${customers.length})`} />
              {admin && <Tab value="dealers" label={`Dealers (${dealers.length})`} />}
            </Tabs>
            <div className={classes.grow} />
            {tab === 'vehicles' && (
              <TextField
                select
                size="small"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                sx={{ minWidth: 190 }}
              >
                <MenuItem value="all">All vehicles</MenuItem>
                <MenuItem value="online">Online now</MenuItem>
                <MenuItem value="soon">{`Expiring in ${SOON_DAYS} days`}</MenuItem>
                <MenuItem value="expired">Expired</MenuItem>
                <MenuItem value="unassigned">Not given to a customer</MenuItem>
              </TextField>
            )}
            <TextField
              size="small"
              placeholder="Search name, IMEI, phone, customer"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
              sx={{ minWidth: 280 }}
            />
          </div>

          {tab === 'vehicles' ? (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Vehicle</TableCell>
                  <TableCell>IMEI / SIM</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Expiry</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shownVehicles.map((v) => (
                  <TableRow key={v.id} hover>
                    <TableCell>
                      <div className={classes.name}>{v.name}</div>
                      <Typography variant="caption" color="textSecondary">
                        {v.model || ''}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <div>{v.uniqueId}</div>
                      <Typography variant="caption" color="textSecondary">
                        {v.phone || ''}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {v.customerIds.length ? (
                        v.customerIds.map(customerName).filter(Boolean).join(', ')
                      ) : (
                        <Typography variant="body2" color="textSecondary">
                          On my account
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {expiryState(v.expirationTime) === 'expired' ? (
                        <Chip size="small" color="error" label="Expired" />
                      ) : (
                        <Chip
                          size="small"
                          color={v.status === 'online' ? 'success' : 'default'}
                          label={
                            v.status === 'online'
                              ? 'Online'
                              : v.status === 'offline'
                                ? 'Offline'
                                : 'Not connected'
                          }
                        />
                      )}
                    </TableCell>
                    <TableCell>{expiryChip(v.expirationTime)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Show on map">
                        <IconButton onClick={() => track(v.id)}>
                          <MyLocationIcon color="primary" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Set expiry">
                        <IconButton onClick={() => setExpiryFor(v)}>
                          <EventIcon color="warning" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Give to a customer">
                        <IconButton onClick={() => setAssignFor(v)}>
                          <PersonIcon color="primary" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit vehicle">
                        <IconButton onClick={() => navigate(`/settings/device/${v.id}`)}>
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {data && shownVehicles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Typography color="textSecondary" align="center">
                        No vehicles here.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Login</TableCell>
                  <TableCell>Phone</TableCell>
                  <TableCell>Vehicles</TableCell>
                  <TableCell>Next expiry</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shownCustomers.map((c) => (
                  <TableRow key={c.id} hover>
                    <TableCell>
                      <div className={classes.name}>{c.name}</div>
                      {c.disabled && <Chip size="small" label="Disabled" />}
                    </TableCell>
                    <TableCell>{c.email}</TableCell>
                    <TableCell>{c.phone || ''}</TableCell>
                    <TableCell>{c.deviceIds.length}</TableCell>
                    <TableCell>{c.deviceIds.length ? expiryChip(nearestExpiry(c)) : ''}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Show this customer's vehicles on the map">
                        <span>
                          <IconButton
                            disabled={!c.deviceIds.length}
                            onClick={() => showCustomer(c)}
                          >
                            <MapIcon color={c.deviceIds.length ? 'primary' : 'disabled'} />
                          </IconButton>
                        </span>
                      </Tooltip>
                      {!c.dealer && (
                        <Tooltip title="Rights: what this customer can see and do">
                          <IconButton onClick={() => setRightsFor(c)}>
                            <AdminPanelSettingsIcon color="primary" />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Edit account">
                        <IconButton onClick={() => navigate(`/settings/user/${c.id}`)}>
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {data && shownCustomers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Typography color="textSecondary" align="center">
                        {tab === 'dealers'
                          ? 'No dealers yet.'
                          : 'No customers yet. Use "New customer".'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </Paper>
      </div>

      <ExpiryDialog
        key={expiryFor?.id}
        vehicle={expiryFor}
        onClose={() => setExpiryFor(null)}
        onSaved={() => {
          setExpiryFor(null);
          reload();
        }}
      />
      <AssignDialog
        key={`a${assignFor?.id}`}
        vehicle={assignFor && vehicles.find((v) => v.id === assignFor.id)}
        customers={customers}
        onClose={() => setAssignFor(null)}
        onSaved={reload}
      />
      <RightsDialog
        key={`r${rightsFor?.id}`}
        customer={rightsFor}
        onClose={() => setRightsFor(null)}
        onSaved={() => {
          setRightsFor(null);
          reload();
        }}
      />
      <CustomerDialog
        open={newCustomer}
        onClose={() => setNewCustomer(false)}
        onSaved={() => {
          setNewCustomer(false);
          reload();
        }}
      />
      <VehicleDialog
        open={newVehicle}
        customers={customers}
        onClose={() => setNewVehicle(false)}
        onSaved={reload}
      />
    </div>
  );
};

export default DealerPage;
