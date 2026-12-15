import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  ButtonBase,
  Checkbox,
  IconButton,
  InputAdornment,
  MenuItem,
  OutlinedInput,
  Select,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import DownloadIcon from '@mui/icons-material/Download';
import PlaceIcon from '@mui/icons-material/Place';
import HistoryIcon from '@mui/icons-material/History';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import usePersistedState from '../common/util/usePersistedState';
import { ALERT_KINDS, alertKind, alertMessage, kindInfo, loadEvents } from './alerts';
import { pkDayStart } from './useTodayKm';
import { pkt } from './format';
import useScopedDevices from '../common/util/useScopedDevices';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: theme.palette.background.default,
  },
  chips: {
    display: 'flex',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5, 2, 1),
    flexWrap: 'wrap',
    flexShrink: 0,
  },
  chip: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    padding: '3px 10px 3px 2px',
    borderRadius: 10,
    border: '1.5px solid',
    fontSize: '0.8rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
    backgroundColor: theme.palette.background.paper,
  },
  count: {
    minWidth: 20,
    padding: '0 6px',
    borderRadius: 8,
    fontSize: '0.72rem',
    textAlign: 'center',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(0.5, 2, 1),
    flexWrap: 'wrap',
  },
  search: {
    width: 280,
    backgroundColor: theme.palette.background.paper,
    borderRadius: 10,
    fontSize: '0.85rem',
  },
  tableWrap: {
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    margin: theme.spacing(0, 2),
    borderRadius: 12,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.8rem',
    '& th': {
      position: 'sticky',
      top: 0,
      zIndex: 1,
      textAlign: 'left',
      fontSize: '0.7rem',
      letterSpacing: '0.04em',
      textTransform: 'uppercase',
      color: theme.palette.text.secondary,
      padding: '10px 12px',
      backgroundColor: theme.palette.background.paper,
      borderBottom: `1px solid ${theme.palette.divider}`,
    },
    '& td': {
      padding: '8px 12px',
      borderBottom: `1px solid ${theme.palette.divider}`,
      verticalAlign: 'middle',
    },
    '& tr:hover td': { backgroundColor: theme.palette.action.hover },
  },
  type: {
    padding: '2px 8px',
    borderRadius: 6,
    fontWeight: 700,
    fontSize: '0.74rem',
    whiteSpace: 'nowrap',
  },
  sev: { fontWeight: 800, fontSize: '0.72rem', textTransform: 'uppercase' },
  footer: {
    display: 'flex',
    gap: theme.spacing(2),
    padding: theme.spacing(1, 2),
    fontSize: '0.78rem',
    color: theme.palette.text.secondary,
    '& b': { color: theme.palette.text.primary },
  },
  empty: { padding: theme.spacing(6), textAlign: 'center', color: theme.palette.text.secondary },
}));

const SEVERITY_COLORS = { high: '#DC2626', medium: '#EA580C', low: '#16A34A' };

const RANGES = {
  today: ['Today', () => [pkDayStart(), new Date()]],
  yesterday: ['Yesterday', () => [pkDayStart(1), pkDayStart()]],
  week: ['Last 7 days', () => [pkDayStart(6), new Date()]],
};

const AlarmConsolePage = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const devices = useScopedDevices();
  const geofences = useSelector((state) => state.geofences.items);
  const liveCount = useSelector((state) => state.events.items.length);

  const [kinds, setKinds] = usePersistedState(
    'xmAlarmKinds',
    ALERT_KINDS.map((k) => k.key).filter((k) => k !== 'other'),
  );
  const [range, setRange] = useState('today');
  const [severity, setSeverity] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [auto, setAuto] = usePersistedState('xmAlarmAuto', true);
  const [seen, setSeen] = usePersistedState('xmAlarmSeen', 0);
  const [items, setItems] = useState(null);
  const [updated, setUpdated] = useState(null);
  const [version, setVersion] = useState(0);

  const deviceKey = Object.keys(devices).join(',');

  useEffect(() => {
    const controller = new AbortController();
    const ids = deviceKey.split(',').filter(Boolean);
    const [from, to] = RANGES[range][1]();
    if (!ids.length) {
      setItems([]);
      return undefined;
    }
    loadEvents(ids, from, to, controller.signal)
      .then((result) => {
        setItems(result);
        setUpdated(Date.now());
      })
      .catch(() => {});
    return () => controller.abort();
  }, [deviceKey, range, version]);

  // a new live alert, or every 30 s while auto refresh is on
  useEffect(() => {
    if (auto && liveCount) setVersion((v) => v + 1);
  }, [auto, liveCount]);
  useEffect(() => {
    if (!auto) return undefined;
    const timer = setInterval(() => setVersion((v) => v + 1), 30000);
    return () => clearInterval(timer);
  }, [auto]);

  const rows = useMemo(
    () =>
      (items || []).map((event) => {
        const kind = alertKind(event);
        const device = devices[event.deviceId];
        return {
          event,
          kind,
          info: kindInfo[kind],
          name: device?.name || `#${event.deviceId}`,
          message: alertMessage(event, device?.name, geofences[event.geofenceId]?.name),
        };
      }),
    [items, devices, geofences],
  );

  const counts = useMemo(() => {
    const result = {};
    rows.forEach((r) => {
      result[r.kind] = (result[r.kind] || 0) + 1;
    });
    return result;
  }, [rows]);

  const filtered = rows.filter(
    (r) =>
      kinds.includes(r.kind) &&
      (severity === 'all' || r.info.severity === severity) &&
      (!keyword ||
        `${r.name} ${r.message} ${r.info.label}`.toLowerCase().includes(keyword.toLowerCase())),
  );

  const levels = { high: 0, medium: 0, low: 0 };
  filtered.forEach((r) => {
    levels[r.info.severity] += 1;
  });

  const toggle = (key) =>
    setKinds(kinds.includes(key) ? kinds.filter((k) => k !== key) : [...kinds, key]);

  const exportCsv = () => {
    const lines = [['Time', 'Vehicle', 'Alert', 'Severity', 'Message', 'Latitude', 'Longitude']];
    filtered.forEach((r) =>
      lines.push([
        pkt(r.event.eventTime),
        r.name,
        r.info.label,
        r.info.severity,
        r.message,
        r.event.attributes?.latitude ?? '',
        r.event.attributes?.longitude ?? '',
      ]),
    );
    const csv = lines
      .map((l) => l.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `alerts-${range}.csv`;
    link.click();
  };

  return (
    <div className={classes.root}>
      <div className={classes.chips}>
        {ALERT_KINDS.map((k) => {
          const on = kinds.includes(k.key);
          return (
            <ButtonBase
              key={k.key}
              className={classes.chip}
              style={{ borderColor: on ? k.color : '#CBD5E1', color: on ? k.color : '#94A3B8' }}
              onClick={() => toggle(k.key)}
            >
              <Checkbox
                size="small"
                checked={on}
                sx={{ p: 0.25, color: k.color, '&.Mui-checked': { color: k.color } }}
              />
              {k.label}
              <span className={classes.count} style={{ backgroundColor: `${k.color}1A` }}>
                {counts[k.key] || 0}
              </span>
            </ButtonBase>
          );
        })}
      </div>
      <div className={classes.toolbar}>
        <OutlinedInput
          size="small"
          className={classes.search}
          placeholder="Search alerts, vehicles..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          startAdornment={
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          }
        />
        <Select
          size="small"
          value={range}
          onChange={(e) => setRange(e.target.value)}
          sx={{ bgcolor: 'background.paper' }}
        >
          {Object.entries(RANGES).map(([key, [label]]) => (
            <MenuItem key={key} value={key}>
              {label}
            </MenuItem>
          ))}
        </Select>
        <Select
          size="small"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          sx={{ bgcolor: 'background.paper' }}
        >
          <MenuItem value="all">All levels</MenuItem>
          <MenuItem value="high">High</MenuItem>
          <MenuItem value="medium">Medium</MenuItem>
          <MenuItem value="low">Low</MenuItem>
        </Select>
        <Button
          size="small"
          variant="outlined"
          startIcon={<DoneAllIcon />}
          onClick={() => setSeen(Date.now())}
        >
          Mark all seen
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<DownloadIcon />}
          onClick={exportCsv}
          disabled={!filtered.length}
        >
          Export
        </Button>
        <div style={{ flex: 1 }} />
        <Typography variant="body2">Auto refresh</Typography>
        <Switch size="small" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
        <Tooltip title="Refresh now">
          <IconButton size="small" onClick={() => setVersion((v) => v + 1)}>
            <RefreshIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Typography variant="caption" color="textSecondary">
          {updated
            ? `Last updated: ${pkt(updated, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}`
            : 'Loading…'}
        </Typography>
      </div>
      <div className={classes.tableWrap}>
        <table className={classes.table}>
          <thead>
            <tr>
              <th>Time</th>
              <th>Vehicle</th>
              <th>Alert type</th>
              <th>Severity</th>
              <th>Message</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 1000).map((r) => {
              const isNew = new Date(r.event.eventTime).getTime() > seen;
              return (
                <tr key={r.event.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {pkt(r.event.eventTime, {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true,
                    })}
                  </td>
                  <td style={{ fontWeight: 700 }}>{r.name}</td>
                  <td>
                    <span
                      className={classes.type}
                      style={{ color: r.info.color, backgroundColor: `${r.info.color}1A` }}
                    >
                      {r.info.label}
                    </span>
                  </td>
                  <td>
                    <span
                      className={classes.sev}
                      style={{ color: SEVERITY_COLORS[r.info.severity] }}
                    >
                      {r.info.severity}
                    </span>
                  </td>
                  <td>{r.message}</td>
                  <td>
                    {isNew ? (
                      <span
                        className={classes.type}
                        style={{ color: '#2563EB', backgroundColor: '#DBEAFE' }}
                      >
                        New
                      </span>
                    ) : (
                      <span
                        style={{
                          color: '#16A34A',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: '0.74rem',
                        }}
                      >
                        <CheckCircleIcon sx={{ fontSize: 14 }} />
                        Seen
                      </span>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Show the vehicle on the map">
                      <IconButton
                        size="small"
                        onClick={() => navigate(`/?device=${r.event.deviceId}`)}
                      >
                        <PlaceIcon fontSize="small" color="error" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Playback around this time">
                      <IconButton
                        size="small"
                        onClick={() => {
                          const at = new Date(r.event.eventTime).getTime();
                          const query = new URLSearchParams({
                            deviceId: r.event.deviceId,
                            from: new Date(at - 30 * 60000).toISOString(),
                            to: new Date(at + 30 * 60000).toISOString(),
                          });
                          navigate(`/replay?${query.toString()}`);
                        }}
                      >
                        <HistoryIcon fontSize="small" color="primary" />
                      </IconButton>
                    </Tooltip>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {items && !filtered.length && (
          <Typography className={classes.empty}>No alerts match your filters.</Typography>
        )}
        {!items && <Typography className={classes.empty}>Loading alerts…</Typography>}
      </div>
      <div className={classes.footer}>
        <span>
          Total Alerts: <b>{filtered.length}</b>
        </span>
        <span style={{ color: SEVERITY_COLORS.high }}>
          High: <b>{levels.high}</b>
        </span>
        <span style={{ color: SEVERITY_COLORS.medium }}>
          Medium: <b>{levels.medium}</b>
        </span>
        <span style={{ color: SEVERITY_COLORS.low }}>
          Low: <b>{levels.low}</b>
        </span>
      </div>
    </div>
  );
};

export default AlarmConsolePage;
