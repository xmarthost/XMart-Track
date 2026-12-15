import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import QRCode from 'react-qr-code';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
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
import Inventory2Icon from '@mui/icons-material/Inventory2Outlined';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCartOutlined';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCarFilledOutlined';
import CloudOffIcon from '@mui/icons-material/CloudOffOutlined';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesomeOutlined';
import TouchAppIcon from '@mui/icons-material/TouchAppOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import FavoriteIcon from '@mui/icons-material/Favorite';
import DesktopWindowsIcon from '@mui/icons-material/DesktopWindowsOutlined';
import BarChartIcon from '@mui/icons-material/BarChart';
import FenceIcon from '@mui/icons-material/Fence';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import RouterIcon from '@mui/icons-material/Router';
import TerminalIcon from '@mui/icons-material/Terminal';
import FlagIcon from '@mui/icons-material/Flag';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import PersonIcon from '@mui/icons-material/Person';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { useAsyncTask, useCatch } from '../reactHelper';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAdministrator } from '../common/util/permissions';
import { sessionActions } from '../store';

// Dealer welcome dashboard (the screen a dealer sees after signing in), laid out like the Tracksolid
// dealer home: My Account menu on the left, Overview / Rapid Sale / Coins tabs, ten counters,
// eight quick links, the account and service provider cards and the app QR code.

const SOON_DAYS = 30;
const FOLLOW_KEY = 'xm.following';
const ALIAS_KEY = 'xm.modelAlias';
const TAB_KEY = 'xmDashboardTab';
// the QR code on the dashboard opens the app on Google Play
const APP_URL = 'https://play.google.com/store/apps/details?id=site.xmarttrack.app';

// flat design: each tile keeps one accent colour (icon chip and number); no gradients or shine
const tile = (from) => from;

const useStyles = makeStyles()((theme) => ({
  page: {
    height: '100%',
    overflow: 'auto',
    display: 'flex',
    background: theme.palette.mode === 'dark' ? theme.palette.background.default : '#EEF3F6',
  },
  side: {
    width: 230,
    minWidth: 230,
    background: theme.palette.background.paper,
    borderRight: `1px solid ${theme.palette.divider}`,
    [theme.breakpoints.down('md')]: { display: 'none' },
  },
  sideTitle: {
    padding: theme.spacing(2, 2.5),
    fontWeight: 800,
    fontSize: '1rem',
    borderBottom: `1px solid ${theme.palette.divider}`,
  },
  sideItem: {
    padding: theme.spacing(1.3, 2.5),
    cursor: 'pointer',
    fontSize: '0.92rem',
    color: theme.palette.text.secondary,
    borderLeft: '4px solid transparent',
    '&:hover': { background: theme.palette.action.hover },
  },
  sideActive: {
    fontWeight: 700,
    color: theme.palette.primary.main,
    background: `${theme.palette.primary.main}14`,
    borderLeftColor: theme.palette.primary.main,
    '&:hover': { background: `${theme.palette.primary.main}1F` },
  },
  main: { flex: 1, minWidth: 0, padding: theme.spacing(2, 3, 4) },
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    marginBottom: theme.spacing(2),
  },
  hello: { fontSize: '1.45rem', fontWeight: 800, color: theme.palette.text.primary },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
    gap: theme.spacing(2.5),
    [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  counters: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    gap: theme.spacing(1.5),
  },
  big: { gridColumn: 'span 2' },
  links: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: theme.spacing(1.5),
  },
  card: {
    position: 'relative',
    borderRadius: 14,
    color: theme.palette.text.primary,
    background: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(2),
    minHeight: 104,
    cursor: 'pointer',
    transition: 'border-color 120ms ease, background 120ms ease',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing(1),
    '&:hover': {
      borderColor: 'var(--accent)',
      background: theme.palette.mode === 'dark' ? theme.palette.action.hover : '#FAFCFD',
    },
  },
  chip: {
    width: 34,
    height: 34,
    flexShrink: 0,
    borderRadius: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--accent)',
    background: 'color-mix(in srgb, var(--accent) 12%, transparent)',
    '& svg': { fontSize: 22 },
  },
  cardTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  value: {
    fontSize: '1.9rem',
    fontWeight: 800,
    lineHeight: 1.1,
    color: theme.palette.text.primary,
  },
  label: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: '0.9rem',
    fontWeight: 600,
    color: theme.palette.text.secondary,
  },
  link: {
    minHeight: 96,
  },
  linkWide: { gridColumn: 'span 2', [theme.breakpoints.down('sm')]: { gridColumn: 'span 3' } },
  info: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.4fr) minmax(0, 1fr)',
    gap: theme.spacing(2.5),
    marginTop: theme.spacing(2.5),
    [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
  },
  infoCard: {
    borderRadius: 14,
    padding: theme.spacing(2, 2.5),
    color: theme.palette.text.primary,
    background: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    display: 'flex',
    gap: theme.spacing(2),
    alignItems: 'flex-start',
    '& b': { fontWeight: 700 },
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    color: theme.palette.primary.main,
    background: `${theme.palette.primary.main}1A`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  panel: {
    background: theme.palette.background.paper,
    borderRadius: 14,
    padding: theme.spacing(2.5),
    border: `1px solid ${theme.palette.divider}`,
  },
}));

const statusOf = (v) => {
  if (v.expirationTime && dayjs(v.expirationTime).isBefore(dayjs())) return 'expired';
  return v.status;
};

const XmDashboardPage = () => {
  const { classes, cx } = useStyles();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const admin = useAdministrator();
  const user = useSelector((state) => state.session.user);
  const server = useSelector((state) => state.session.server);
  const events = useSelector((state) => state.events.items);

  const [data, setData] = useState(null);
  const [fleet, setFleet] = useState(null);
  const [version, setVersion] = useState(0);
  // opened from the dashboard's "Dealer tools" menu: /dealer-tools?section=sale
  const asked = new URLSearchParams(useLocation().search).get('section');
  const [section, setSection] = useState(
    ['messages', 'virtual', 'alias', 'report'].includes(asked) ? asked : 'account',
  );
  const [defaultTab, setDefaultTab] = useState(
    () => window.localStorage.getItem(TAB_KEY) || 'overview',
  );
  const [tab, setTab] = useState(['sale', 'coins'].includes(asked) ? asked : defaultTab);
  const [list, setList] = useState(null); // { title, vehicles } shown in a dialog

  useAsyncTask(
    async ({ signal }) => {
      const [summary, all] = await Promise.all([
        fetchOrThrow('api/xmart/dealer', { signal }).then((r) => r.json()),
        fetchOrThrow('api/xmart/dealer/fleet', { signal }).then((r) => r.json()),
      ]);
      setData(summary);
      setFleet(all);
    },
    [version],
  );
  const reload = () => setVersion((v) => v + 1);

  const vehicles = useMemo(() => data?.vehicles || [], [data]);
  const customers = useMemo(() => (data?.customers || []).filter((c) => !c.dealer), [data]);
  const following = useMemo(
    () =>
      String(user?.attributes?.[FOLLOW_KEY] || '')
        .split(',')
        .filter(Boolean)
        .map(Number),
    [user],
  );
  const alarmIds = useMemo(() => {
    const since = dayjs().subtract(24, 'hour');
    const fromPositions = (fleet?.positions || [])
      .filter((p) => p.attributes?.alarm && dayjs(p.fixTime).isAfter(since))
      .map((p) => p.deviceId);
    const fromEvents = events.filter((e) => e.type === 'alarm').map((e) => e.deviceId);
    return new Set([...fromPositions, ...fromEvents]);
  }, [fleet, events]);

  const groups = useMemo(() => {
    const soon = (v) =>
      v.expirationTime &&
      dayjs(v.expirationTime).isAfter(dayjs()) &&
      dayjs(v.expirationTime).diff(dayjs(), 'day') <= SOON_DAYS;
    return {
      stock: vehicles.filter((v) => v.customerIds.length === 0),
      total: vehicles,
      online: vehicles.filter((v) => statusOf(v) === 'online'),
      offline: vehicles.filter(
        (v) => statusOf(v) !== 'online' && v.lastUpdate && statusOf(v) !== 'expired',
      ),
      soon: vehicles.filter(soon),
      expired: vehicles.filter((v) => statusOf(v) === 'expired'),
      activated: vehicles.filter((v) => v.lastUpdate),
      inactive: vehicles.filter((v) => !v.lastUpdate),
      alerting: vehicles.filter((v) => alarmIds.has(v.id)),
      following: vehicles.filter((v) => following.includes(v.id)),
    };
  }, [vehicles, alarmIds, following]);

  const saveUserAttributes = useCatch(async (changes) => {
    const attributes = { ...user.attributes, ...changes };
    Object.keys(changes).forEach((key) => {
      if (changes[key] === '' || changes[key] == null) delete attributes[key];
    });
    const response = await fetchOrThrow(`api/users/${user.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...user, attributes }),
    });
    dispatch(sessionActions.updateUser(await response.json()));
  });
  const toggleFollow = (id) => {
    const next = following.includes(id) ? following.filter((f) => f !== id) : [...following, id];
    saveUserAttributes({ [FOLLOW_KEY]: next.join(',') });
  };

  const counters = [
    ['stock', 'Stock', <Inventory2Icon key="i" />, tile('#7C3AED'), true],
    ['total', 'Total', <ShoppingCartIcon key="i" />, tile('#9D174D'), true],
    ['online', 'Online', <DirectionsCarIcon key="i" />, tile('#0EA5E9')],
    ['offline', 'Offline', <CloudOffIcon key="i" />, tile('#14B8A6')],
    ['soon', 'Expiring Soon', <HourglassTopIcon key="i" />, tile('#22C55E')],
    ['expired', 'Expired', <HourglassEmptyIcon key="i" />, tile('#334155')],
    ['activated', 'Activated', <AutoAwesomeIcon key="i" />, tile('#16A34A')],
    ['inactive', 'Inactive', <TouchAppIcon key="i" />, tile('#1D4ED8')],
    ['alerting', 'Alerting Devices', <WarningAmberIcon key="i" />, tile('#F97316')],
    ['following', 'Following', <FavoriteBorderIcon key="i" />, tile('#38BDF8')],
  ];

  const links = [
    ['Monitor', <DesktopWindowsIcon key="i" />, tile('#06B6D4'), () => navigate('/'), false],
    ['Report', <BarChartIcon key="i" />, tile('#475569'), () => setSection('report'), true],
    ['Geo Fence', <FenceIcon key="i" />, tile('#0284C7'), () => navigate('/geofences')],
    ['Account', <ManageAccountsIcon key="i" />, tile('#7E22CE'), () => navigate('/dealer')],
    [
      'Device Management',
      <RouterIcon key="i" />,
      tile('#0D9488'),
      () => navigate('/settings/devices'),
    ],
    ['Command', <TerminalIcon key="i" />, tile('#2563EB'), () => navigate('/settings/commands')],
    ['POI', <FlagIcon key="i" />, tile('#15803D'), () => navigate('/geofences')],
    ['Alerts', <NotificationsActiveIcon key="i" />, tile('#B91C1C'), () => navigate('/events')],
  ];

  const type = admin ? 'Administrator' : (user.userLimit || 0) !== 0 ? 'Distributor' : 'User';
  const provider = {
    name: server.attributes?.['xm.provider.name'] || server.attributes?.title || 'XMart Track',
    contact: server.attributes?.['xm.provider.contact'] || '',
    phone: server.attributes?.['xm.provider.phone'] || '',
  };
  const appUrl = APP_URL;

  const overview = (
    <>
      <div className={classes.grid}>
        <div className={classes.counters}>
          {counters.map(([key, label, icon, background, big]) => (
            <div
              key={key}
              className={cx(classes.card, big && classes.big)}
              style={{ '--accent': background }}
              onClick={() => setList({ key, title: label, vehicles: groups[key] })}
            >
              <div className={classes.cardTop}>
                <span className={classes.label}>{label}</span>
                <span className={classes.chip}>{icon}</span>
              </div>
              <span className={classes.value}>{data ? groups[key].length : '…'}</span>
            </div>
          ))}
        </div>
        <div className={classes.links}>
          {links.map(([label, icon, background, onClick, wide]) => (
            <div
              key={label}
              className={cx(classes.card, classes.link, wide && classes.linkWide)}
              style={{ '--accent': background }}
              onClick={onClick}
            >
              <span className={classes.chip}>{icon}</span>
              <span
                className={classes.label}
                style={{ fontSize: '0.98rem', fontWeight: 700, color: 'inherit' }}
              >
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className={classes.info}>
        <div className={classes.infoCard}>
          <span className={classes.avatar}>
            <PersonIcon />
          </span>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={800}>{user.name}</Typography>
            <Typography variant="body2">
              Account: <b>{user.email}</b>
            </Typography>
            <Typography variant="body2">
              Account Type: <b>{type}</b>
            </Typography>
            <Typography variant="body2">
              Telephone: <b>{user.phone || '—'}</b>
            </Typography>
          </Box>
        </div>
        <div className={classes.infoCard}>
          <span className={classes.avatar}>
            <SupportAgentIcon />
          </span>
          <Box sx={{ minWidth: 0 }}>
            <Typography fontWeight={800}>My Service Provider</Typography>
            <Typography variant="body2">
              Service Provider: <b>{provider.name}</b>
            </Typography>
            <Typography variant="body2">
              Contact: <b>{provider.contact || '—'}</b>
            </Typography>
            <Typography variant="body2">
              Telephone: <b>{provider.phone || '—'}</b>
            </Typography>
          </Box>
        </div>
        <div
          className={classes.infoCard}
          style={{ alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Box>
            <Typography fontWeight={800}>Scan to get the app</Typography>
            <Typography variant="body2" color="textSecondary">
              Opens XMart Track on Google Play
            </Typography>
            <Button
              size="small"
              variant="contained"
              disableElevation
              startIcon={<NotificationsActiveIcon />}
              sx={{ mt: 1, whiteSpace: 'nowrap' }}
              onClick={() => navigate('/events')}
            >
              {`Alerts (${events.length})`}
            </Button>
          </Box>
          <Box
            sx={{
              background: '#FFFFFF',
              p: 0.75,
              borderRadius: 2,
              lineHeight: 0,
              border: 1,
              borderColor: 'divider',
            }}
          >
            <QRCode value={appUrl} size={92} />
          </Box>
        </div>
      </div>
    </>
  );

  return (
    <div className={classes.page}>
      <aside className={classes.side}>
        <div className={classes.sideTitle}>My Account</div>
        {[
          ['account', 'Account Details'],
          ['messages', `Messages (${events.length})`],
          ['virtual', 'Virtual Account'],
          ['alias', 'Model Name Alias'],
          ['report', 'Report'],
        ].map(([key, label]) => (
          <div
            key={key}
            className={cx(classes.sideItem, section === key && classes.sideActive)}
            onClick={() => setSection(key)}
          >
            {label}
          </div>
        ))}
      </aside>
      <main className={classes.main}>
        <div className={classes.bar}>
          <Typography className={classes.hello}>{`Hello, ${user.name}`}</Typography>
          <Box sx={{ flex: 1 }} />
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={defaultTab === tab}
                onChange={(e) => {
                  const next = e.target.checked ? tab : 'overview';
                  try {
                    window.localStorage.setItem(TAB_KEY, next);
                  } catch {
                    // private window: the choice is kept until the page closes
                  }
                  setDefaultTab(next);
                }}
              />
            }
            label="Display this tab by default"
          />
        </div>
        {section === 'account' && (
          <>
            <Tabs value={tab} onChange={(_, value) => setTab(value)} sx={{ mb: 2 }}>
              <Tab value="overview" label="Overview" />
              <Tab value="sale" label="Rapid Sale" />
              <Tab value="coins" label="Coins & Renewals" />
            </Tabs>
            {tab === 'overview' && overview}
            {tab === 'sale' && (
              <RapidSale
                stock={groups.stock}
                customers={customers}
                onDone={reload}
                classes={classes}
              />
            )}
            {tab === 'coins' && <Renewals vehicles={vehicles} onDone={reload} classes={classes} />}
          </>
        )}
        {section === 'messages' && (
          <Messages events={events} vehicles={vehicles} classes={classes} />
        )}
        {section === 'virtual' && (
          <VirtualAccount vehicles={vehicles} onDone={reload} classes={classes} />
        )}
        {section === 'alias' && (
          <ModelAlias
            vehicles={vehicles}
            aliases={(() => {
              try {
                return JSON.parse(user.attributes?.[ALIAS_KEY] || '{}');
              } catch {
                return {};
              }
            })()}
            onSave={(aliases) => saveUserAttributes({ [ALIAS_KEY]: JSON.stringify(aliases) })}
            classes={classes}
          />
        )}
        {section === 'report' && <Reports classes={classes} />}
      </main>

      <Dialog open={Boolean(list)} onClose={() => setList(null)} fullWidth maxWidth="md">
        <DialogTitle>{list ? `${list.title} (${list.vehicles.length})` : ''}</DialogTitle>
        <DialogContent>
          {list && !list.vehicles.length && (
            <Typography color="textSecondary">No vehicles here.</Typography>
          )}
          {list && list.vehicles.length > 0 && (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell />
                  <TableCell>Vehicle</TableCell>
                  <TableCell>IMEI</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Expiry</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.vehicles.map((v) => (
                  <TableRow key={v.id} hover>
                    <TableCell padding="checkbox">
                      <Tooltip title={following.includes(v.id) ? 'Stop following' : 'Follow'}>
                        <IconButton size="small" onClick={() => toggleFollow(v.id)}>
                          {following.includes(v.id) ? (
                            <FavoriteIcon fontSize="small" color="error" />
                          ) : (
                            <FavoriteBorderIcon fontSize="small" />
                          )}
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                    <TableCell>{v.name}</TableCell>
                    <TableCell>{v.uniqueId}</TableCell>
                    <TableCell>
                      {v.customerIds
                        .map((id) => (data?.customers || []).find((c) => c.id === id)?.name)
                        .filter(Boolean)
                        .join(', ') || 'Stock'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={
                          statusOf(v) === 'expired' ? 'Expired' : v.lastUpdate ? v.status : 'never'
                        }
                        color={
                          statusOf(v) === 'online'
                            ? 'success'
                            : statusOf(v) === 'expired'
                              ? 'error'
                              : 'default'
                        }
                      />
                    </TableCell>
                    <TableCell>
                      {v.expirationTime ? dayjs(v.expirationTime).format('YYYY-MM-DD') : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Typography variant="caption" color="textSecondary" sx={{ flex: 1, pl: 2 }}>
            Tap the heart to follow a vehicle; followed vehicles are counted under Following.
          </Typography>
          <Button onClick={() => setList(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

// Rapid Sale: a vehicle from stock goes to a customer (existing or new) with its expiry, in one step
const RapidSale = ({ stock, customers, onDone, classes }) => {
  const [deviceId, setDeviceId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [years, setYears] = useState(1);
  const [done, setDone] = useState(null);
  const sell = useCatch(async () => {
    const device = await fetchOrThrow(`api/devices/${deviceId}`).then((r) => r.json());
    await fetchOrThrow(`api/devices/${deviceId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...device,
        expirationTime: dayjs().add(years, 'year').endOf('day').toISOString(),
      }),
    });
    await fetchOrThrow('api/permissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: Number(customerId), deviceId: Number(deviceId) }),
    });
    setDone(
      `${device.name} is now with ${customers.find((c) => c.id === Number(customerId))?.name}.`,
    );
    setDeviceId('');
    onDone();
  });
  return (
    <div className={classes.panel}>
      <Typography variant="h6" fontWeight={800} gutterBottom>
        Rapid Sale
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
        Give a vehicle from your stock to a customer and set its subscription in one step. New
        customers are added from Account → New customer.
      </Typography>
      {done && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {done}
        </Alert>
      )}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { md: '1fr 1fr 160px auto' } }}>
        <TextField
          select
          label={`Stock vehicle (${stock.length})`}
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
        >
          {stock.map((v) => (
            <MenuItem key={v.id} value={v.id}>{`${v.name} • ${v.uniqueId}`}</MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Customer"
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
        >
          {customers.map((c) => (
            <MenuItem key={c.id} value={c.id}>{`${c.name} • ${c.email}`}</MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Subscription"
          value={years}
          onChange={(e) => setYears(Number(e.target.value))}
        >
          {[1, 2, 3, 5].map((y) => (
            <MenuItem key={y} value={y}>{`${y} year${y > 1 ? 's' : ''}`}</MenuItem>
          ))}
        </TextField>
        <Button variant="contained" disabled={!deviceId || !customerId} onClick={sell}>
          Sell
        </Button>
      </Box>
    </div>
  );
};

// Coins & Renewals: XMart Track has no coin balance; renewals are the subscriptions that end soon
const Renewals = ({ vehicles, onDone, classes }) => {
  const due = vehicles
    .filter((v) => v.expirationTime && dayjs(v.expirationTime).diff(dayjs(), 'day') <= 60)
    .sort((a, b) => dayjs(a.expirationTime).valueOf() - dayjs(b.expirationTime).valueOf());
  const renew = useCatch(async (v) => {
    const device = await fetchOrThrow(`api/devices/${v.id}`).then((r) => r.json());
    const from = dayjs(device.expirationTime).isAfter(dayjs())
      ? dayjs(device.expirationTime)
      : dayjs();
    await fetchOrThrow(`api/devices/${v.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...device,
        expirationTime: from.add(1, 'year').endOf('day').toISOString(),
      }),
    });
    onDone();
  });
  return (
    <div className={classes.panel}>
      <Typography variant="h6" fontWeight={800} gutterBottom>
        Coins & Renewals
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
        Subscriptions that end in the next 60 days or have ended. Renew adds one year.
      </Typography>
      {!due.length && <Typography color="textSecondary">Nothing to renew.</Typography>}
      {due.length > 0 && (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Vehicle</TableCell>
              <TableCell>IMEI</TableCell>
              <TableCell>Expiry</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {due.map((v) => (
              <TableRow key={v.id}>
                <TableCell>{v.name}</TableCell>
                <TableCell>{v.uniqueId}</TableCell>
                <TableCell
                  sx={{
                    color: dayjs(v.expirationTime).isBefore(dayjs())
                      ? 'error.main'
                      : 'warning.main',
                    fontWeight: 700,
                  }}
                >
                  {dayjs(v.expirationTime).format('YYYY-MM-DD')}
                </TableCell>
                <TableCell align="right">
                  <Button size="small" variant="outlined" onClick={() => renew(v)}>
                    Renew 1 year
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
};

const Messages = ({ events, vehicles, classes }) => (
  <div className={classes.panel}>
    <Typography variant="h6" fontWeight={800} gutterBottom>
      Messages
    </Typography>
    {!events.length && <Typography color="textSecondary">No new messages.</Typography>}
    {events.slice(0, 50).map((e) => (
      <Box key={e.id} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="body2" fontWeight={700}>
          {`${vehicles.find((v) => v.id === e.deviceId)?.name || 'Vehicle'} • ${e.type}`}
        </Typography>
        <Typography variant="caption" color="textSecondary">
          {dayjs(e.eventTime).format('YYYY-MM-DD HH:mm:ss')}
        </Typography>
      </Box>
    ))}
  </div>
);

// Virtual account: a read-only login (e.g. for an office or a viewer) that sees chosen vehicles and
// cannot send commands or change anything
const VirtualAccount = ({ vehicles, onDone, classes }) => {
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [chosen, setChosen] = useState([]);
  const [done, setDone] = useState(null);
  const create = useCatch(async () => {
    const response = await fetchOrThrow('api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        readonly: true,
        deviceReadonly: true,
        limitCommands: true,
        deviceLimit: 0,
        userLimit: 0,
        attributes: { 'xm.virtual': true },
      }),
    });
    const created = await response.json();
    await Promise.all(
      chosen.map((deviceId) =>
        fetchOrThrow('api/permissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: created.id, deviceId }),
        }),
      ),
    );
    setDone(`Virtual account "${created.email}" created with ${chosen.length} vehicle(s).`);
    setValues({ name: '', email: '', password: '' });
    setChosen([]);
    onDone();
  });
  return (
    <div className={classes.panel}>
      <Typography variant="h6" fontWeight={800} gutterBottom>
        Virtual Account
      </Typography>
      <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
        A view-only login: it sees the vehicles you choose, cannot send commands and cannot change
        settings.
      </Typography>
      {done && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {done}
        </Alert>
      )}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { md: '1fr 1fr 1fr' } }}>
        <TextField
          label="Name"
          value={values.name}
          onChange={(e) => setValues({ ...values, name: e.target.value })}
        />
        <TextField
          label="Login"
          value={values.email}
          onChange={(e) => setValues({ ...values, email: e.target.value })}
        />
        <TextField
          label="Password"
          type="password"
          value={values.password}
          onChange={(e) => setValues({ ...values, password: e.target.value })}
          helperText="At least 6 characters"
        />
      </Box>
      <TextField
        select
        fullWidth
        sx={{ mt: 2 }}
        label="Vehicles it can see"
        value={chosen}
        onChange={(e) => setChosen(e.target.value)}
        slotProps={{ select: { multiple: true } }}
      >
        {vehicles.map((v) => (
          <MenuItem key={v.id} value={v.id}>{`${v.name} • ${v.uniqueId}`}</MenuItem>
        ))}
      </TextField>
      <Button
        sx={{ mt: 2 }}
        variant="contained"
        disabled={
          !values.name.trim() ||
          !values.email.trim() ||
          values.password.length < 6 ||
          !chosen.length
        }
        onClick={create}
      >
        Create virtual account
      </Button>
    </div>
  );
};

// Model Name Alias: your own name for each tracker model (shown on this dashboard)
const ModelAlias = ({ vehicles, aliases, onSave, classes }) => {
  const [values, setValues] = useState(aliases);
  const models = Object.entries(
    vehicles.reduce(
      (all, v) => ({ ...all, [v.model || 'Unknown']: (all[v.model || 'Unknown'] || 0) + 1 }),
      {},
    ),
  ).sort((a, b) => b[1] - a[1]);
  return (
    <div className={classes.panel}>
      <Typography variant="h6" fontWeight={800} gutterBottom>
        Model Name Alias
      </Typography>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Model</TableCell>
            <TableCell>Vehicles</TableCell>
            <TableCell>Alias</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {models.map(([model, count]) => (
            <TableRow key={model}>
              <TableCell>{model}</TableCell>
              <TableCell>{count}</TableCell>
              <TableCell>
                <TextField
                  size="small"
                  value={values[model] || ''}
                  placeholder="e.g. Bike tracker"
                  onChange={(e) => setValues({ ...values, [model]: e.target.value })}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Button sx={{ mt: 2 }} variant="contained" onClick={() => onSave(values)}>
        Save
      </Button>
    </div>
  );
};

const Reports = ({ classes }) => {
  const navigate = useNavigate();
  const items = [
    ['Fleet statistics', '/reports/dashboard'],
    ['Trips', '/reports/trips'],
    ['Stops (parking)', '/reports/stops'],
    ['Summary (km, speed, engine hours)', '/reports/summary'],
    ['Events & alarms', '/reports/events'],
    ['Route', '/reports/route'],
    ['Geofence visits', '/reports/geofences'],
    ['Chart', '/reports/chart'],
  ];
  return (
    <div className={classes.panel}>
      <Typography variant="h6" fontWeight={800} gutterBottom>
        Report
      </Typography>
      <Box
        sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { md: 'repeat(4, 1fr)', xs: '1fr' } }}
      >
        {items.map(([label, path]) => (
          <Button
            key={path}
            variant="outlined"
            startIcon={<BarChartIcon />}
            onClick={() => navigate(path)}
          >
            {label}
          </Button>
        ))}
      </Box>
    </div>
  );
};

export default XmDashboardPage;
