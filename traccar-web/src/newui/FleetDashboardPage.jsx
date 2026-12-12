import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Button, ButtonBase, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import RouteIcon from '@mui/icons-material/Route';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import EventBusyIcon from '@mui/icons-material/EventBusy';
import BuildIcon from '@mui/icons-material/Build';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import SpeedIcon from '@mui/icons-material/Speed';
import HourglassBottomIcon from '@mui/icons-material/HourglassBottom';
import { STATUS_ROWS, liveStatus, statusColor, statusLabel, stopSince } from './liveState';
import useTodayKm, { pkDayStart } from './useTodayKm';
import { ALERT_KINDS, alertKind, loadEvents } from './alerts';
import { ago, kmh, pkt, span } from './format';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    overflow: 'auto',
    padding: theme.spacing(2),
    backgroundColor: theme.palette.background.default,
  },
  kpis: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
    gap: theme.spacing(1.5),
    marginBottom: theme.spacing(2),
  },
  kpi: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    padding: theme.spacing(1.5, 2),
    borderRadius: 14,
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    borderLeft: '4px solid',
    textAlign: 'left',
  },
  kpiValue: { fontSize: '1.7rem', fontWeight: 800, lineHeight: 1.1 },
  kpiLabel: { fontSize: '0.75rem', color: theme.palette.text.secondary, fontWeight: 600 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
    gap: theme.spacing(2),
  },
  card: {
    borderRadius: 14,
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    padding: theme.spacing(2),
    display: 'flex',
    flexDirection: 'column',
    minHeight: 300,
  },
  cardHead: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginBottom: theme.spacing(1.5),
  },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    display: 'grid',
    placeItems: 'center',
    color: '#fff',
  },
  cardTitle: { fontWeight: 800, fontSize: '0.95rem', flex: 1 },
  legend: {
    display: 'grid',
    gridTemplateColumns: '1fr',
    gap: 6,
    fontSize: '0.82rem',
    whiteSpace: 'nowrap',
  },
  dot: { width: 10, height: 10, borderRadius: 5, display: 'inline-block', marginRight: 6 },
  list: { overflow: 'auto', maxHeight: 230, margin: 0, padding: 0, listStyle: 'none' },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: '7px 4px',
    borderBottom: `1px solid ${theme.palette.divider}`,
    fontSize: '0.82rem',
    cursor: 'pointer',
    '&:hover': { backgroundColor: theme.palette.action.hover },
  },
  itemName: {
    flex: 1,
    fontWeight: 700,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  muted: { color: theme.palette.text.secondary, fontSize: '0.78rem' },
  big: {
    display: 'flex',
    gap: theme.spacing(2.5),
    marginBottom: theme.spacing(1),
    '& > div': { minWidth: 0 },
  },
  bigValue: { fontSize: '1.3rem', fontWeight: 800, whiteSpace: 'nowrap' },
  alertGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: theme.spacing(1) },
  alertTile: {
    borderRadius: 10,
    padding: theme.spacing(1, 1.25),
    textAlign: 'left',
    display: 'block',
  },
  empty: {
    color: theme.palette.text.secondary,
    fontSize: '0.85rem',
    padding: theme.spacing(3, 0),
    textAlign: 'center',
  },
}));

const SPEED_BANDS = [
  ['1–20', 0, 20, '#2563EB'],
  ['20–40', 20, 40, '#0891B2'],
  ['40–60', 40, 60, '#16A34A'],
  ['60–80', 60, 80, '#CA8A04'],
  ['80–100', 80, 100, '#EA580C'],
  ['100+', 100, Infinity, '#DC2626'],
];

const DAY = 24 * 3600 * 1000;

const Card = ({ icon, color, title, action, children }) => {
  const { classes } = useStyles();
  return (
    <div className={classes.card}>
      <div className={classes.cardHead}>
        <div className={classes.cardIcon} style={{ backgroundColor: color }}>
          {icon}
        </div>
        <Typography className={classes.cardTitle}>{title}</Typography>
        {action}
      </div>
      {children}
    </div>
  );
};

const FleetDashboardPage = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const allDevices = useSelector((state) => state.devices.items);
  const customer = useSelector((state) => state.devices.customer);
  const positions = useSelector((state) => state.session.positions);
  const maintenances = useSelector((state) => state.maintenances.items);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const devices = useMemo(() => {
    const ids = customer ? new Set(customer.deviceIds) : null;
    return Object.values(allDevices).filter((d) => !ids || ids.has(d.id));
  }, [allDevices, customer]);

  const ids = useMemo(() => devices.map((d) => d.id), [devices]);
  const todayKm = useTodayKm(ids);

  const [events, setEvents] = useState(null);
  const idKey = ids.join(',');
  useEffect(() => {
    const controller = new AbortController();
    if (!idKey) {
      setEvents([]);
      return undefined;
    }
    loadEvents(idKey.split(','), pkDayStart(), new Date(), controller.signal)
      .then(setEvents)
      .catch(() => {});
    return () => controller.abort();
  }, [idKey]);

  const stats = useMemo(() => {
    const counts = Object.fromEntries(STATUS_ROWS.map((r) => [r.key, 0]));
    const rows = devices.map((device) => {
      const position = positions[device.id];
      const status = liveStatus(device, position);
      counts[status] = (counts[status] || 0) + 1;
      return { device, position, status };
    });
    counts.all = rows.length;
    return { rows, counts };
    // now: statuses change with time
  }, [devices, positions, now]);

  const pie = STATUS_ROWS.filter((r) => r.key !== 'all' && stats.counts[r.key]).map((r) => ({
    name: r.label,
    value: stats.counts[r.key],
    color: r.color,
  }));

  const usage = useMemo(() => {
    const list = devices
      .map((d) => ({ id: d.id, name: d.name, km: (todayKm[d.id]?.distance || 0) / 1000 }))
      .sort((a, b) => b.km - a.km);
    const total = list.reduce((sum, it) => sum + it.km, 0);
    const used = list.filter((it) => it.km >= 0.5).length;
    return { top: list.slice(0, 8).filter((it) => it.km > 0), total, used };
  }, [devices, todayKm]);

  const idle = stats.rows
    .filter((r) => r.status === 'idle')
    .map((r) => ({ ...r, since: stopSince(r.device, r.position) }))
    .sort((a, b) => new Date(a.since) - new Date(b.since));

  const offline = stats.rows
    .filter((r) => r.status === 'offline' || r.status === 'inactive')
    .map((r) => ({ ...r, last: r.device.lastUpdate }))
    .sort((a, b) => new Date(a.last || 0) - new Date(b.last || 0));

  const renewals = devices
    .filter((d) => d.expirationTime && new Date(d.expirationTime).getTime() < now + 30 * DAY)
    .sort((a, b) => new Date(a.expirationTime) - new Date(b.expirationTime));

  const speedBands = SPEED_BANDS.map(([name, min, max, color]) => ({
    name,
    color,
    value: stats.rows.filter((r) => {
      if (r.status !== 'moving') return false;
      const speed = kmh(r.position?.speed);
      return speed >= min && speed < max;
    }).length,
  }));

  const alertCounts = useMemo(() => {
    const result = {};
    (events || []).forEach((e) => {
      const kind = alertKind(e);
      result[kind] = (result[kind] || 0) + 1;
    });
    return result;
  }, [events]);

  const maintenanceEvents = (events || []).filter((e) => e.type === 'maintenance');
  const maintenanceList = Object.values(maintenances);

  const open = (id) => navigate(`/?device=${id}`);

  return (
    <div className={classes.root}>
      <div className={classes.kpis}>
        {STATUS_ROWS.map((r) => (
          <ButtonBase
            key={r.key}
            className={classes.kpi}
            style={{ borderLeftColor: r.color }}
            onClick={() => navigate('/objects', { state: { status: r.key } })}
          >
            <span className={classes.kpiValue} style={{ color: r.color }}>
              {stats.counts[r.key] || 0}
            </span>
            <span className={classes.kpiLabel}>{r.key === 'all' ? 'Total Vehicles' : r.label}</span>
          </ButtonBase>
        ))}
      </div>

      <div className={classes.grid}>
        <Card icon={<DirectionsCarIcon fontSize="small" />} color="#2563EB" title="Fleet Status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flex: 1 }}>
            <div style={{ width: 170, height: 170, position: 'relative' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={pie}
                    dataKey="value"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {pie.map((p) => (
                      <Cell key={p.name} fill={p.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <div className={classes.bigValue}>{stats.counts.all}</div>
                  <div className={classes.muted}>vehicles</div>
                </div>
              </div>
            </div>
            <div className={classes.legend} style={{ flex: 1 }}>
              {STATUS_ROWS.filter((r) => r.key !== 'all').map((r) => (
                <div key={r.key}>
                  <span className={classes.dot} style={{ backgroundColor: r.color }} />
                  {r.label}: <b>{stats.counts[r.key] || 0}</b>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card icon={<RouteIcon fontSize="small" />} color="#16A34A" title="Fleet Usage Today">
          <div className={classes.big}>
            <div>
              <div className={classes.bigValue}>{usage.total.toFixed(1)} km</div>
              <div className={classes.muted}>total distance</div>
            </div>
            <div>
              <div className={classes.bigValue}>
                {usage.used ? (usage.total / usage.used).toFixed(1) : '0.0'} km
              </div>
              <div className={classes.muted}>average per used vehicle</div>
            </div>
            <div>
              <div className={classes.bigValue}>{usage.used}</div>
              <div className={classes.muted}>vehicles used</div>
            </div>
          </div>
          {usage.top.length ? (
            <div style={{ flex: 1, minHeight: 160 }}>
              <ResponsiveContainer>
                <BarChart data={usage.top} layout="vertical" margin={{ left: 0, right: 16 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    interval={0}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip formatter={(v) => `${v.toFixed(1)} km`} />
                  <Bar
                    dataKey="km"
                    fill="#16A34A"
                    radius={[0, 6, 6, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className={classes.empty}>No driving yet today.</div>
          )}
        </Card>

        <Card
          icon={<NotificationsActiveIcon fontSize="small" />}
          color="#DC2626"
          title={`Today's Alerts (${events ? events.length : '…'})`}
          action={
            <Button size="small" onClick={() => navigate('/alarm-console')}>
              Open console
            </Button>
          }
        >
          <div className={classes.alertGrid}>
            {ALERT_KINDS.filter((k) => k.key !== 'other').map((k) => (
              <ButtonBase
                key={k.key}
                className={classes.alertTile}
                style={{ backgroundColor: `${k.color}14` }}
                onClick={() => navigate('/alarm-console')}
              >
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: k.color }}>
                  {alertCounts[k.key] || 0}
                </div>
                <div className={classes.muted}>{k.label}</div>
              </ButtonBase>
            ))}
          </div>
        </Card>

        <Card
          icon={<HourglassBottomIcon fontSize="small" />}
          color="#F59E0B"
          title={`Fleet Idle (${idle.length})`}
        >
          {idle.length ? (
            <ul className={classes.list}>
              {idle.map((r) => (
                <li key={r.device.id} className={classes.item} onClick={() => open(r.device.id)}>
                  <span className={classes.dot} style={{ backgroundColor: statusColor.idle }} />
                  <span className={classes.itemName}>{r.device.name}</span>
                  <span className={classes.muted}>engine on, standing</span>
                  <b>{r.since ? span(now - new Date(r.since).getTime()) : '-'}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className={classes.empty}>No vehicle is idling right now.</div>
          )}
        </Card>

        <Card
          icon={<SpeedIcon fontSize="small" />}
          color="#0891B2"
          title={`Live Speed (${stats.counts.moving || 0} moving)`}
        >
          <div style={{ flex: 1, minHeight: 200 }}>
            <ResponsiveContainer>
              <BarChart data={speedBands} margin={{ top: 8, right: 8, left: -20 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => [`${v} vehicles`, 'km/h']} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {speedBands.map((b) => (
                    <Cell key={b.name} fill={b.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          icon={<WifiOffIcon fontSize="small" />}
          color="#475569"
          title={`Offline / Not Connected (${offline.length})`}
        >
          {offline.length ? (
            <ul className={classes.list}>
              {offline.map((r) => (
                <li key={r.device.id} className={classes.item} onClick={() => open(r.device.id)}>
                  <span
                    className={classes.dot}
                    style={{ backgroundColor: statusColor[r.status] }}
                  />
                  <span className={classes.itemName}>{r.device.name}</span>
                  <span className={classes.muted}>{statusLabel[r.status]}</span>
                  <b>{r.last ? ago(r.last) : 'never'}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className={classes.empty}>All vehicles are connected.</div>
          )}
        </Card>

        <Card
          icon={<EventBusyIcon fontSize="small" />}
          color="#7C3AED"
          title={`Renewals (${renewals.length})`}
        >
          {renewals.length ? (
            <ul className={classes.list}>
              {renewals.map((d) => {
                const expired = new Date(d.expirationTime).getTime() < now;
                return (
                  <li
                    key={d.id}
                    className={classes.item}
                    onClick={() => navigate(`/settings/device/${d.id}`)}
                  >
                    <span
                      className={classes.dot}
                      style={{ backgroundColor: expired ? '#DC2626' : '#F59E0B' }}
                    />
                    <span className={classes.itemName}>{d.name}</span>
                    <span className={classes.muted}>{expired ? 'expired' : 'expires'}</span>
                    <b>
                      {pkt(d.expirationTime, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </b>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={classes.empty}>No subscription ends in the next 30 days.</div>
          )}
        </Card>

        <Card
          icon={<BuildIcon fontSize="small" />}
          color="#0D9488"
          title="Maintenance"
          action={
            <Button size="small" onClick={() => navigate('/settings/maintenances')}>
              Manage
            </Button>
          }
        >
          <div className={classes.big}>
            <div>
              <div className={classes.bigValue}>{maintenanceList.length}</div>
              <div className={classes.muted}>reminders set</div>
            </div>
            <div>
              <div
                className={classes.bigValue}
                style={{ color: maintenanceEvents.length ? '#DC2626' : undefined }}
              >
                {maintenanceEvents.length}
              </div>
              <div className={classes.muted}>due today</div>
            </div>
          </div>
          {maintenanceEvents.length ? (
            <ul className={classes.list}>
              {maintenanceEvents.map((e) => (
                <li key={e.id} className={classes.item} onClick={() => open(e.deviceId)}>
                  <span className={classes.itemName}>{allDevices[e.deviceId]?.name}</span>
                  <span className={classes.muted}>
                    {maintenances[e.maintenanceId]?.name || 'Service due'}
                  </span>
                  <b>{pkt(e.eventTime, { hour: '2-digit', minute: '2-digit', hour12: true })}</b>
                </li>
              ))}
            </ul>
          ) : (
            <div className={classes.empty}>
              {maintenanceList.length
                ? 'No service is due today.'
                : 'Add oil change or service reminders under Maintenance.'}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default FleetDashboardPage;
