import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import * as maplibregl from 'maplibre-gl';
import {
  Avatar,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListItemIcon,
  ListSubheader,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import WifiIcon from '@mui/icons-material/Wifi';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import NotificationsIcon from '@mui/icons-material/NotificationsNone';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonthOutlined';
import PauseCircleIcon from '@mui/icons-material/PauseCircleOutlined';
import HistoryIcon from '@mui/icons-material/History';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import PeopleIcon from '@mui/icons-material/PeopleOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import MonitorIcon from '@mui/icons-material/DesktopWindowsOutlined';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import CheckIcon from '@mui/icons-material/Check';
import TimelineIcon from '@mui/icons-material/Timeline';
import SpeedIcon from '@mui/icons-material/Speed';
import LoginIcon from '@mui/icons-material/Login';
import LogoutIcon from '@mui/icons-material/Logout';
import CloudOffIcon from '@mui/icons-material/CloudOffOutlined';
import KeyIcon from '@mui/icons-material/VpnKeyOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlined';
import SupportAgentIcon from '@mui/icons-material/SupportAgentOutlined';
import StorefrontIcon from '@mui/icons-material/StorefrontOutlined';
import MapView, { map } from '../map/core/MapView';
import { toMapCoordinates, xmZoom } from '../map/core/mapUtil';
import { useAdministrator, useManager } from '../common/util/permissions';
import { LiveMarkers } from './LiveMapLayers';
import { liveStatus } from './liveState';
import { alertKind, kindInfo, loadEvents } from './alerts';
import { pkDayStart } from './useTodayKm';
import { ago } from './format';
import useMapResize from './useMapResize';
import { HOME_KEY, homeTab } from './homeTab';

const FOLLOW_KEY = 'xm.following';
const DAY = 24 * 3600 * 1000;
const SOON_DAYS = 30;
const TEAL = '#0F9D8F';

const useStyles = makeStyles()((theme) => {
  const dark = theme.palette.mode === 'dark';
  const card = {
    borderRadius: 16,
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${dark ? theme.palette.divider : '#E8EEF5'}`,
    boxShadow: dark ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.04)',
  };
  return {
    root: {
      height: '100%',
      overflow: 'auto',
      padding: theme.spacing(3, 3.5),
      backgroundColor: dark ? theme.palette.background.default : '#F5F8FC',
      [theme.breakpoints.down('sm')]: { padding: theme.spacing(2) },
    },
    top: {
      display: 'flex',
      alignItems: 'flex-start',
      gap: theme.spacing(2),
      marginBottom: theme.spacing(2.5),
      flexWrap: 'wrap',
    },
    hello: { fontSize: '1.65rem', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2 },
    helloSub: { color: theme.palette.text.secondary, marginTop: 4, fontSize: '0.95rem' },
    tabButton: {
      ...card,
      textTransform: 'none',
      fontWeight: 600,
      color: theme.palette.text.primary,
      padding: theme.spacing(1, 1.75),
      borderRadius: 12,
      whiteSpace: 'nowrap',
    },
    row4: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
      gap: theme.spacing(2),
      marginBottom: theme.spacing(2),
      [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
      [theme.breakpoints.down('sm')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
    },
    row5: {
      display: 'grid',
      gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
      gap: theme.spacing(2),
      marginBottom: theme.spacing(2),
      [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
      [theme.breakpoints.down('sm')]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
    },
    stat: {
      ...card,
      position: 'relative',
      overflow: 'hidden',
      display: 'flex',
      alignItems: 'center',
      gap: theme.spacing(2),
      padding: theme.spacing(2.5, 2.5),
      textAlign: 'left',
      justifyContent: 'flex-start',
      transition: 'border-color 120ms',
      '&:hover': { borderColor: 'var(--accent)' },
    },
    statSmall: { padding: theme.spacing(1.75, 2), gap: theme.spacing(1.5) },
    statIcon: {
      width: 64,
      height: 64,
      borderRadius: '50%',
      flexShrink: 0,
      display: 'grid',
      placeItems: 'center',
      color: 'var(--accent)',
      backgroundColor: 'color-mix(in srgb, var(--accent) 13%, transparent)',
      '& svg': { fontSize: 30 },
      position: 'relative',
      zIndex: 1,
    },
    statIconSmall: { width: 46, height: 46, '& svg': { fontSize: 22 } },
    statValue: {
      fontSize: '1.9rem',
      fontWeight: 800,
      lineHeight: 1.1,
      position: 'relative',
      zIndex: 1,
    },
    statValueSmall: { fontSize: '1.45rem' },
    statLabel: {
      color: theme.palette.text.secondary,
      fontSize: '0.88rem',
      fontWeight: 500,
      position: 'relative',
      zIndex: 1,
    },
    wave: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: '52%',
      height: '55%',
      opacity: 0.8,
      pointerEvents: 'none',
    },
    percent: {
      position: 'absolute',
      top: 12,
      right: 12,
      zIndex: 1,
      fontSize: '0.75rem',
      fontWeight: 700,
      padding: '2px 8px',
      borderRadius: 8,
      color: '#15803D',
      backgroundColor: dark ? 'rgba(34,197,94,0.15)' : '#DCFCE7',
    },
    middle: {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 2.15fr) minmax(0, 1fr)',
      gap: theme.spacing(2),
      marginBottom: theme.spacing(2),
      [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
    },
    bottom: {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr) minmax(0, 1fr)',
      gap: theme.spacing(2),
      [theme.breakpoints.down('lg')]: { gridTemplateColumns: 'minmax(0, 1fr)' },
    },
    card: {
      ...card,
      padding: theme.spacing(2, 2.25),
      display: 'flex',
      flexDirection: 'column',
      minWidth: 0,
    },
    cardHead: {
      display: 'flex',
      alignItems: 'center',
      gap: theme.spacing(1),
      marginBottom: theme.spacing(1.5),
      minHeight: 34,
    },
    cardTitle: { fontWeight: 800, fontSize: '1.02rem', flex: 1, whiteSpace: 'nowrap' },
    headIcon: { color: TEAL, display: 'flex', '& svg': { fontSize: 22 } },
    viewAll: {
      textTransform: 'none',
      fontWeight: 600,
      color: TEAL,
      whiteSpace: 'nowrap',
      borderRadius: 10,
    },
    outlined: {
      textTransform: 'none',
      fontWeight: 600,
      borderRadius: 10,
      whiteSpace: 'nowrap',
      color: theme.palette.text.primary,
      borderColor: theme.palette.divider,
    },
    mapBox: {
      position: 'relative',
      height: 360,
      borderRadius: 12,
      overflow: 'hidden',
      [theme.breakpoints.down('sm')]: { height: 280 },
      // the card has its own zoom buttons; the full map's controls stay on the live map
      '& .maplibregl-ctrl-top-right, & .maplibregl-ctrl-top-left': { display: 'none' },
    },
    mapButtons: {
      position: 'absolute',
      top: 12,
      left: 12,
      zIndex: 2,
      display: 'flex',
      flexDirection: 'column',
      gap: theme.spacing(1),
    },
    mapButtonGroup: {
      display: 'flex',
      flexDirection: 'column',
      borderRadius: 10,
      overflow: 'hidden',
      backgroundColor: theme.palette.background.paper,
      boxShadow: '0 2px 6px rgba(15,23,42,0.18)',
      '& button': { borderRadius: 0, width: 38, height: 38 },
      '& button + button': { borderTop: `1px solid ${theme.palette.divider}` },
    },
    legend: {
      position: 'absolute',
      right: 12,
      bottom: 30,
      zIndex: 2,
      display: 'flex',
      gap: theme.spacing(1.75),
      padding: theme.spacing(0.75, 1.5),
      borderRadius: 10,
      fontSize: '0.8rem',
      fontWeight: 500,
      backgroundColor: theme.palette.background.paper,
      boxShadow: '0 2px 6px rgba(15,23,42,0.18)',
    },
    dot: { width: 9, height: 9, borderRadius: 5, display: 'inline-block', marginRight: 6 },
    rows: { display: 'flex', flexDirection: 'column' },
    row: {
      display: 'flex',
      alignItems: 'center',
      gap: theme.spacing(1.5),
      padding: theme.spacing(1.1, 0.5),
      borderBottom: `1px solid ${dark ? theme.palette.divider : '#EEF2F7'}`,
      textAlign: 'left',
      justifyContent: 'flex-start',
      borderRadius: 8,
      '&:last-of-type': { borderBottom: 'none' },
      '&:hover': { backgroundColor: theme.palette.action.hover },
    },
    rowIcon: {
      width: 38,
      height: 38,
      borderRadius: '50%',
      flexShrink: 0,
      display: 'grid',
      placeItems: 'center',
      color: 'var(--accent)',
      backgroundColor: 'color-mix(in srgb, var(--accent) 13%, transparent)',
      '& svg': { fontSize: 20 },
    },
    rowText: { flex: 1, minWidth: 0 },
    rowTitle: {
      fontWeight: 700,
      fontSize: '0.88rem',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
    rowSub: {
      color: theme.palette.text.secondary,
      fontSize: '0.8rem',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
    rowTime: { color: theme.palette.text.secondary, fontSize: '0.78rem', whiteSpace: 'nowrap' },
    empty: {
      color: theme.palette.text.secondary,
      fontSize: '0.86rem',
      padding: theme.spacing(4, 0),
      textAlign: 'center',
    },
    account: { display: 'flex', gap: theme.spacing(1.75), alignItems: 'flex-start' },
    accountAvatar: {
      width: 52,
      height: 52,
      fontWeight: 800,
      fontSize: '1.3rem',
      backgroundColor: 'color-mix(in srgb, #0F9D8F 14%, transparent)',
      color: TEAL,
    },
    fact: {
      display: 'grid',
      gridTemplateColumns: '122px minmax(0, 1fr)',
      gap: theme.spacing(1),
      fontSize: '0.84rem',
      padding: '3px 0',
      '& > span:first-of-type': { color: theme.palette.text.secondary },
      '& > span:last-of-type': {
        fontWeight: 600,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      },
    },
  };
});

// the faint wave drawn behind each number
const Wave = ({ color, seed = 0 }) => {
  const points = [0.55, 0.62, 0.45, 0.58, 0.38, 0.5, 0.3, 0.42, 0.22].map((v, i) => {
    const wobble = Math.sin((i + 1) * (seed + 1.7)) * 0.08;
    return [i * 25, 100 * Math.min(0.9, Math.max(0.1, v + wobble))];
  });
  let line = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const mid = (x0 + x1) / 2;
    line += ` C ${mid} ${y0}, ${mid} ${y1}, ${x1} ${y1}`;
  }
  const id = `wave-${seed}`;
  return (
    <svg viewBox="0 0 200 100" preserveAspectRatio="none" style={{ display: 'block' }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.12" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L 200 100 L 0 100 Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeOpacity="0.28" strokeWidth="1.4" />
    </svg>
  );
};

const Stat = ({ classes, cx, color, icon, value, label, small, seed, percent, onClick }) => (
  <ButtonBase
    className={cx(classes.stat, small && classes.statSmall)}
    style={{ '--accent': color }}
    onClick={onClick}
  >
    <span className={cx(classes.statIcon, small && classes.statIconSmall)}>{icon}</span>
    <Box sx={{ minWidth: 0 }}>
      <div className={cx(classes.statValue, small && classes.statValueSmall)}>{value}</div>
      <div className={classes.statLabel}>{label}</div>
    </Box>
    {percent != null && <span className={classes.percent}>{`${percent}%`}</span>}
    <span className={classes.wave}>
      <Wave color={color} seed={seed} />
    </span>
  </ButtonBase>
);

// fits the map to the vehicles once (later position updates must not move the map under the user)
const FitOnce = ({ positions }) => {
  const doneRef = useRef(false);
  useEffect(() => {
    if (doneRef.current || !positions.length) return;
    doneRef.current = true;
    const coords = positions.map((p) => toMapCoordinates(p.longitude, p.latitude));
    if (coords.length === 1) {
      map.jumpTo({ center: coords[0], zoom: xmZoom() });
      return;
    }
    const bounds = coords.reduce(
      (b, c) => b.extend(c),
      new maplibregl.LngLatBounds(coords[0], coords[0]),
    );
    map.fitBounds(bounds, { padding: 40, maxZoom: 14, duration: 0 });
  }, [positions]);
  return null;
};

const fit = (positions) => {
  const coords = positions.map((p) => toMapCoordinates(p.longitude, p.latitude));
  if (!coords.length) return;
  const bounds = coords.reduce(
    (b, c) => b.extend(c),
    new maplibregl.LngLatBounds(coords[0], coords[0]),
  );
  map.fitBounds(bounds, { padding: 40, maxZoom: 14 });
};

const ALERT_ICONS = {
  overspeed: <SpeedIcon />,
  geofenceIn: <LoginIcon />,
  geofenceOut: <LogoutIcon />,
  offline: <CloudOffIcon />,
  ignitionOn: <KeyIcon />,
  ignitionOff: <KeyIcon />,
};
const ALERT_TITLES = {
  overspeed: 'Overspeed Alert',
  geofenceIn: 'Geofence Entered',
  geofenceOut: 'Geofence Exited',
  offline: 'Device Offline',
  ignitionOn: 'Ignition ON',
  ignitionOff: 'Ignition OFF',
  powerCut: 'Power Cut',
  lowBattery: 'Low Battery',
  sos: 'SOS Alarm',
};
// kinds that are not alerts (normal driving)
const QUIET = new Set(['moving', 'stopped', 'online']);

const DEALER_TOOLS = [
  ['sale', 'Rapid Sale'],
  ['coins', 'Coins & Renewals'],
  ['messages', 'Messages'],
  ['virtual', 'Virtual Account'],
  ['alias', 'Model Name Alias'],
  ['report', 'Dealer Report'],
];

const greeting = () => {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'Asia/Karachi',
    }).format(new Date()),
  );
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

const HomeDashboardPage = () => {
  const { classes, cx } = useStyles();
  const navigate = useNavigate();
  const admin = useAdministrator();
  const manager = useManager();
  const user = useSelector((state) => state.session.user);
  const server = useSelector((state) => state.session.server);
  const allDevices = useSelector((state) => state.devices.items);
  const customer = useSelector((state) => state.devices.customer);
  const positions = useSelector((state) => state.session.positions);
  const selectedId = useSelector((state) => state.devices.selectedId);
  const [now, setNow] = useState(Date.now());
  const [menu, setMenu] = useState(null);
  const [home, setHome] = useState(homeTab);
  const [list, setList] = useState(null);
  const [days, setDays] = useState(7);
  const [daysMenu, setDaysMenu] = useState(null);

  useMapResize('xm-home-map');

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  // a car clicked on the small map opens it on the live map
  const firstSelectedRef = useRef(selectedId);
  useEffect(() => {
    if (selectedId && selectedId !== firstSelectedRef.current) navigate('/');
  }, [selectedId, navigate]);

  const devices = useMemo(() => {
    const ids = customer ? new Set(customer.deviceIds) : null;
    return Object.values(allDevices).filter((d) => !ids || ids.has(d.id));
  }, [allDevices, customer]);
  const ids = useMemo(() => devices.map((d) => d.id), [devices]);
  const idKey = ids.join(',');

  const following = useMemo(
    () =>
      String(user?.attributes?.[FOLLOW_KEY] || '')
        .split(',')
        .filter(Boolean)
        .map(Number),
    [user],
  );

  const groups = useMemo(() => {
    const expired = (d) => d.expirationTime && new Date(d.expirationTime).getTime() < now;
    const soon = (d) => {
      const t = d.expirationTime ? new Date(d.expirationTime).getTime() : null;
      return t && t >= now && t < now + SOON_DAYS * DAY;
    };
    const online = devices.filter((d) => d.status === 'online' && !expired(d));
    return {
      total: devices,
      online,
      offline: devices.filter((d) => d.status !== 'online' || expired(d)),
      activated: devices.filter((d) => d.lastUpdate),
      inactive: devices.filter((d) => !d.lastUpdate),
      soon: devices.filter(soon),
      expired: devices.filter(expired),
      following: devices.filter((d) => following.includes(d.id)),
    };
  }, [devices, following, now]);

  // today's alerts (Pakistan day) of these vehicles
  const [events, setEvents] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    if (!idKey) {
      setEvents([]);
      return undefined;
    }
    const load = () =>
      loadEvents(idKey.split(','), pkDayStart(), new Date(), controller.signal)
        .then((rows) => setEvents(rows.filter((e) => !QUIET.has(alertKind(e)))))
        .catch(() => {});
    load();
    const timer = setInterval(load, 2 * 60 * 1000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [idKey]);

  // vehicles that drove each day (daily summary report, in batches)
  const [analytics, setAnalytics] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const from = pkDayStart(days - 1);
      const to = new Date();
      const perDay = {};
      const keys = [];
      for (let i = days - 1; i >= 0; i -= 1) {
        const day = pkDayStart(i);
        const key = day.toISOString().slice(0, 10);
        keys.push([key, day]);
        perDay[key] = new Set();
      }
      const list = idKey ? idKey.split(',') : [];
      for (let i = 0; i < list.length; i += 80) {
        const query = new URLSearchParams({
          from: from.toISOString(),
          to: to.toISOString(),
          daily: 'true',
        });
        list.slice(i, i + 80).forEach((id) => query.append('deviceId', id));
        try {
          const response = await fetch(`api/reports/summary?${query.toString()}`, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          });
          if (response.ok) {
            (await response.json()).forEach((row) => {
              if ((row.distance || 0) < 200) return;
              // the row's day in Pakistan time
              const start = new Date(new Date(row.startTime).getTime() + 5 * 3600 * 1000);
              const key = new Date(`${start.toISOString().slice(0, 10)}T00:00:00+05:00`)
                .toISOString()
                .slice(0, 10);
              if (perDay[key]) perDay[key].add(row.deviceId);
            });
          }
        } catch {
          if (controller.signal.aborted) return;
        }
      }
      setAnalytics(
        keys.map(([key, day]) => ({
          key,
          name: new Intl.DateTimeFormat('en-US', {
            weekday: days <= 7 ? 'short' : undefined,
            day: days <= 7 ? undefined : 'numeric',
            month: days <= 7 ? undefined : 'short',
            timeZone: 'Asia/Karachi',
          }).format(new Date(day.getTime() + 6 * 3600 * 1000)),
          vehicles: perDay[key].size,
        })),
      );
    };
    setAnalytics(null);
    load();
    return () => controller.abort();
  }, [idKey, days]);

  const mapPositions = useMemo(
    () => devices.map((d) => positions[d.id]).filter(Boolean),
    [devices, positions],
  );
  const hasPositions = mapPositions.length > 0;

  const recentAlerts = (events || []).slice(0, 5);
  const activity = useMemo(
    () =>
      devices
        .filter((d) => d.lastUpdate)
        .sort((a, b) => new Date(b.lastUpdate) - new Date(a.lastUpdate))
        .slice(0, 4)
        .map((d) => {
          const status = liveStatus(d, positions[d.id]);
          if (status === 'offline' || status === 'inactive' || status === 'expired') {
            return {
              device: d,
              title: 'Vehicle Offline',
              color: '#DC2626',
              icon: <DirectionsCarIcon />,
            };
          }
          if (status === 'moving') {
            return { device: d, title: 'Location Updated', color: '#2563EB', icon: <PlaceIcon /> };
          }
          return {
            device: d,
            title: 'Vehicle Online',
            color: '#16A34A',
            icon: <DirectionsCarIcon />,
          };
        }),
    // now: the "ago" times and states change with time
    [devices, positions, now],
  );

  const percent = devices.length ? Math.round((groups.online.length / devices.length) * 100) : 0;
  const type = admin ? 'Administrator' : (user.userLimit || 0) !== 0 ? 'Distributor' : 'User';
  const provider = {
    name: server.attributes?.['xm.provider.name'] || server.attributes?.title || 'XMart Track',
    contact: server.attributes?.['xm.provider.contact'] || '',
    phone: server.attributes?.['xm.provider.phone'] || '',
  };
  const firstName = (user.name || '').split(' ')[0];

  const chooseHome = (value) => {
    try {
      window.localStorage.setItem(HOME_KEY, value);
    } catch {
      // private window: kept until the page closes
    }
    setHome(value);
    setMenu(null);
  };

  const open = (key, title) => setList({ title, vehicles: groups[key] });

  return (
    <div className={classes.root}>
      <div className={classes.top}>
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography className={classes.hello}>{`${greeting()}, ${firstName} 👋`}</Typography>
          <Typography className={classes.helloSub}>
            {customer
              ? `Here's what's happening with ${customer.name}'s fleet today.`
              : "Here's what's happening with your fleet today."}
          </Typography>
        </Box>
        <Button
          variant="outlined"
          className={classes.tabButton}
          startIcon={<MonitorIcon />}
          endIcon={<KeyboardArrowDownIcon />}
          onClick={(e) => setMenu(e.currentTarget)}
        >
          Display this tab by default
        </Button>
        <Menu
          anchorEl={menu}
          open={Boolean(menu)}
          onClose={() => setMenu(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <ListSubheader sx={{ lineHeight: '32px' }}>Open after login</ListSubheader>
          {[
            ['dashboard', 'Dashboard'],
            ['live', 'Live Tracking'],
          ].map(([key, label]) => (
            <MenuItem key={key} onClick={() => chooseHome(key)}>
              <ListItemIcon>{home === key && <CheckIcon fontSize="small" />}</ListItemIcon>
              {label}
            </MenuItem>
          ))}
          {manager && <Divider />}
          {manager && <ListSubheader sx={{ lineHeight: '32px' }}>Dealer tools</ListSubheader>}
          {manager &&
            DEALER_TOOLS.map(([key, label]) => (
              <MenuItem
                key={key}
                onClick={() => {
                  setMenu(null);
                  navigate(`/dealer-tools?section=${key}`);
                }}
              >
                <ListItemIcon>
                  <StorefrontIcon fontSize="small" />
                </ListItemIcon>
                {label}
              </MenuItem>
            ))}
        </Menu>
      </div>

      <div className={classes.row4}>
        <Stat
          classes={classes}
          cx={cx}
          color={TEAL}
          seed={1}
          icon={<DirectionsCarIcon />}
          value={devices.length}
          label="Total Vehicles"
          onClick={() => open('total', 'Total Vehicles')}
        />
        <Stat
          classes={classes}
          cx={cx}
          color="#16A34A"
          seed={2}
          icon={<WifiIcon />}
          value={groups.online.length}
          label="Online"
          percent={percent}
          onClick={() => open('online', 'Online')}
        />
        <Stat
          classes={classes}
          cx={cx}
          color="#F97316"
          seed={3}
          icon={<WifiOffIcon />}
          value={groups.offline.length}
          label="Offline"
          onClick={() => open('offline', 'Offline')}
        />
        <Stat
          classes={classes}
          cx={cx}
          color="#EF4444"
          seed={4}
          icon={<NotificationsIcon />}
          value={events ? events.length : '…'}
          label="Active Alerts"
          onClick={() => navigate('/alarm-console')}
        />
      </div>

      <div className={classes.row5}>
        {[
          ['activated', 'Activated', '#3B82F6', <CalendarMonthIcon key="i" />],
          ['inactive', 'Inactive', '#8B5CF6', <PauseCircleIcon key="i" />],
          ['soon', 'Expiring Soon', '#14B8A6', <HistoryIcon key="i" />],
          ['expired', 'Expired', '#F97316', <WarningAmberIcon key="i" />],
          ['following', 'Following', '#A855F7', <PeopleIcon key="i" />],
        ].map(([key, label, color, icon], index) => (
          <Stat
            key={key}
            classes={classes}
            cx={cx}
            small
            color={color}
            seed={5 + index}
            icon={icon}
            value={groups[key].length}
            label={label}
            onClick={() => open(key, label)}
          />
        ))}
      </div>

      <div className={classes.middle}>
        <div className={classes.card}>
          <div className={classes.cardHead}>
            <span className={classes.headIcon}>
              <PlaceIcon />
            </span>
            <Typography className={classes.cardTitle} sx={{ flex: '0 0 auto !important' }}>
              Live Fleet Overview
            </Typography>
            <Chip
              size="small"
              label="• Live"
              sx={{
                fontWeight: 700,
                color: '#15803D',
                backgroundColor: 'color-mix(in srgb, #22C55E 15%, transparent)',
              }}
            />
            <Box sx={{ flex: 1 }} />
            <Button
              variant="outlined"
              size="small"
              className={classes.outlined}
              endIcon={<ArrowForwardIcon />}
              onClick={() => navigate('/')}
            >
              View All Vehicles
            </Button>
          </div>
          <div className={classes.mapBox} id="xm-home-map">
            <MapView>
              <LiveMarkers positions={mapPositions} />
              <FitOnce positions={mapPositions} />
            </MapView>
            <div className={classes.mapButtons}>
              <div className={classes.mapButtonGroup}>
                <IconButton size="small" onClick={() => map.zoomIn()}>
                  <AddIcon fontSize="small" />
                </IconButton>
                <IconButton size="small" onClick={() => map.zoomOut()}>
                  <RemoveIcon fontSize="small" />
                </IconButton>
              </div>
              <div className={classes.mapButtonGroup}>
                <IconButton size="small" disabled={!hasPositions} onClick={() => fit(mapPositions)}>
                  <MyLocationIcon fontSize="small" />
                </IconButton>
              </div>
            </div>
            <div className={classes.legend}>
              <span>
                <span className={classes.dot} style={{ backgroundColor: '#16A34A' }} />
                Online
              </span>
              <span>
                <span className={classes.dot} style={{ backgroundColor: '#DC2626' }} />
                Offline
              </span>
              <span>
                <span className={classes.dot} style={{ backgroundColor: '#2563EB' }} />
                Moving
              </span>
            </div>
          </div>
        </div>

        <div className={classes.card}>
          <div className={classes.cardHead}>
            <span className={classes.headIcon}>
              <NotificationsIcon />
            </span>
            <Typography className={classes.cardTitle}>Recent Alerts</Typography>
            <Button
              className={classes.viewAll}
              endIcon={<ArrowForwardIcon />}
              onClick={() => navigate('/alarm-console')}
            >
              View All
            </Button>
          </div>
          <div className={classes.rows}>
            {events && !recentAlerts.length && (
              <div className={classes.empty}>No alerts today. All is well.</div>
            )}
            {!events && <div className={classes.empty}>Loading…</div>}
            {recentAlerts.map((event) => {
              const kind = alertKind(event);
              const info = kindInfo[kind] || kindInfo.other;
              return (
                <ButtonBase
                  key={event.id}
                  className={classes.row}
                  style={{ '--accent': info.color }}
                  onClick={() => navigate('/alarm-console')}
                >
                  <span className={classes.rowIcon}>
                    {ALERT_ICONS[kind] || <ErrorOutlineIcon />}
                  </span>
                  <span className={classes.rowText}>
                    <div className={classes.rowTitle}>{ALERT_TITLES[kind] || info.label}</div>
                    <div className={classes.rowSub}>
                      {allDevices[event.deviceId]?.name || `#${event.deviceId}`}
                    </div>
                  </span>
                  <span className={classes.rowTime}>{ago(event.eventTime)}</span>
                </ButtonBase>
              );
            })}
          </div>
        </div>
      </div>

      <div className={classes.bottom}>
        <div className={classes.card}>
          <div className={classes.cardHead}>
            <span className={classes.headIcon}>
              <TimelineIcon />
            </span>
            <Typography className={classes.cardTitle}>Recent Activity</Typography>
            <Button
              className={classes.viewAll}
              endIcon={<ArrowForwardIcon />}
              onClick={() => navigate('/objects')}
            >
              View All
            </Button>
          </div>
          <div className={classes.rows}>
            {!activity.length && <div className={classes.empty}>No activity yet.</div>}
            {activity.map((row) => (
              <ButtonBase
                key={row.device.id}
                className={classes.row}
                style={{ '--accent': row.color }}
                onClick={() => navigate(`/?device=${row.device.id}`)}
              >
                <span className={classes.rowIcon}>{row.icon}</span>
                <span className={classes.rowText}>
                  <div className={classes.rowTitle}>{`${row.title} – ${row.device.name}`}</div>
                  <div className={classes.rowSub}>{ago(row.device.lastUpdate)}</div>
                </span>
              </ButtonBase>
            ))}
          </div>
        </div>

        <div className={classes.card}>
          <div className={classes.cardHead}>
            <span className={classes.headIcon}>
              <TimelineIcon />
            </span>
            <Typography className={classes.cardTitle}>Fleet Analytics</Typography>
            <Button
              variant="outlined"
              size="small"
              className={classes.outlined}
              endIcon={<KeyboardArrowDownIcon />}
              onClick={(e) => setDaysMenu(e.currentTarget)}
            >
              {`Last ${days} Days`}
            </Button>
            <Menu anchorEl={daysMenu} open={Boolean(daysMenu)} onClose={() => setDaysMenu(null)}>
              {[7, 14, 30].map((value) => (
                <MenuItem
                  key={value}
                  selected={value === days}
                  onClick={() => {
                    setDays(value);
                    setDaysMenu(null);
                  }}
                >
                  {`Last ${value} Days`}
                </MenuItem>
              ))}
            </Menu>
          </div>
          <Box sx={{ height: 210, mx: -1 }}>
            {analytics ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="xm-home-area" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={TEAL} stopOpacity={0.28} />
                      <stop offset="100%" stopColor={TEAL} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgba(148,163,184,0.25)" />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                    interval="preserveStartEnd"
                  />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                  <ChartTooltip
                    formatter={(value) => [`${value} Vehicles`, 'Active']}
                    contentStyle={{ borderRadius: 10, fontSize: 12 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="vehicles"
                    stroke={TEAL}
                    strokeWidth={2.5}
                    fill="url(#xm-home-area)"
                    dot={{ r: 3, fill: TEAL, strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className={classes.empty}>Loading…</div>
            )}
          </Box>
        </div>

        <div className={classes.card}>
          <div className={classes.cardHead}>
            <span className={classes.headIcon}>
              <PeopleIcon />
            </span>
            <Typography className={classes.cardTitle}>Account Information</Typography>
            <Button
              className={classes.viewAll}
              endIcon={<ArrowForwardIcon />}
              onClick={() => navigate(`/settings/user/${user.id}`)}
            >
              View Details
            </Button>
          </div>
          <div className={classes.account}>
            <Avatar className={classes.accountAvatar}>
              {(user.name || '?').charAt(0).toUpperCase()}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography fontWeight={800} sx={{ mb: 0.5 }}>
                {user.name}
              </Typography>
              <div className={classes.fact}>
                <span>Account:</span>
                <span>{user.email}</span>
              </div>
              <div className={classes.fact}>
                <span>Account Type:</span>
                <span>{type}</span>
              </div>
              <div className={classes.fact}>
                <span>Telephone:</span>
                <span>{user.phone || '–'}</span>
              </div>
            </Box>
          </div>
          <Divider sx={{ my: 1.5 }} />
          <div className={classes.account}>
            <Avatar className={classes.accountAvatar}>
              <SupportAgentIcon />
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <div className={classes.fact}>
                <span>Service Provider:</span>
                <span>{provider.name}</span>
              </div>
              <div className={classes.fact}>
                <span>Contact:</span>
                <span>{provider.contact || '–'}</span>
              </div>
              <div className={classes.fact}>
                <span>Telephone:</span>
                <span>{provider.phone || '–'}</span>
              </div>
            </Box>
          </div>
        </div>
      </div>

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
                  <TableCell>Vehicle</TableCell>
                  <TableCell>IMEI</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Last update</TableCell>
                  <TableCell>Expiry</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {list.vehicles.map((d) => (
                  <TableRow
                    key={d.id}
                    hover
                    sx={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/?device=${d.id}`)}
                  >
                    <TableCell>{d.name}</TableCell>
                    <TableCell>{d.uniqueId}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={d.status}
                        color={d.status === 'online' ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell>{d.lastUpdate ? ago(d.lastUpdate) : 'never'}</TableCell>
                    <TableCell>
                      {d.expirationTime
                        ? new Date(d.expirationTime).toISOString().slice(0, 10)
                        : '–'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setList(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default HomeDashboardPage;
