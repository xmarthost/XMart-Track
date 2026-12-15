import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Chip,
  Container,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAsyncTask, useCatch } from '../reactHelper';
import { useRestriction } from '../common/util/permissions';
import useScopedDevices from '../common/util/useScopedDevices';
import { geofencesActions } from '../store';
import {
  DAYS,
  buildCalendar,
  defaultSchedule,
  describeSchedule,
  isExpired,
  toBase64,
} from '../common/util/geofenceSchedule';

// XMart geofence editor (the same as the app): name, the vehicles it works for, when it is active
// (always / one time / daily / chosen days, saved as a Traccar calendar plus xmSchedule), pause, and
// the account's enter / exit alerts. The shape is drawn on the Geofences map.

const WHATSAPP = 'xmwhatsapp';
const PUSH = 'firebase';
const modes = [
  ['always', 'Always'],
  ['once', 'One time'],
  ['daily', 'Daily'],
  ['days', 'Chosen days'],
];

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const scheduleOf = (g) => {
  try {
    return g?.attributes?.xmSchedule ? JSON.parse(g.attributes.xmSchedule) : null;
  } catch {
    return null;
  }
};

const XmGeofencePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const devices = useSelector((state) => state.devices.items);
  const limitCommands = useRestriction('limitCommands');
  const scoped = useScopedDevices(); // the list: the customer chosen in the top bar

  const [geofence, setGeofence] = useState(null);
  const [name, setName] = useState('');
  const [deviceIds, setDeviceIds] = useState([]);
  const [linked, setLinked] = useState([]);
  const [schedule, setScheduleState] = useState(defaultSchedule());
  const [alerts, setAlerts] = useState({ enter: true, exit: true });
  const [cutOnExit, setCutOnExit] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificators, setNotificators] = useState([]);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  useAsyncTask(
    async ({ signal }) => {
      if (!id) return;
      const g = await fetchOrThrow(`api/geofences/${id}`, { signal }).then((r) => r.json());
      setGeofence(g);
      setName(g.name || '');
      setScheduleState({ ...defaultSchedule(), ...(scheduleOf(g) || {}) });
      setCutOnExit(Boolean(g.attributes?.xmCutOnExit));
      const [items, types] = await Promise.all([
        fetchOrThrow('api/notifications', { signal }).then((r) => r.json()),
        fetchOrThrow('api/notifications/notificators', { signal }).then((r) => r.json()),
      ]);
      setNotifications(items);
      setNotificators(types.map((t) => t.type));
      setAlerts({
        enter: items.some((n) => n.type === 'geofenceEnter'),
        exit: items.some((n) => n.type === 'geofenceExit'),
      });
      // which vehicles this geofence works for (a paused geofence keeps them in xmDevices)
      const ids = [];
      await Promise.all(
        Object.keys(devices).map(async (deviceId) => {
          const list = await fetchOrThrow(`api/geofences?deviceId=${deviceId}`, { signal })
            .then((r) => r.json())
            .catch(() => []);
          if (list.some((x) => x.id === g.id)) ids.push(Number(deviceId));
        }),
      );
      setLinked(ids);
      setDeviceIds(g.attributes?.xmPaused ? JSON.parse(g.attributes.xmDevices || '[]') : ids);
    },
    [id, Object.keys(devices).length],
  );

  const paused = Boolean(geofence?.attributes?.xmPaused);
  const setSchedule = (patch) => setScheduleState((s) => ({ ...s, ...patch }));
  const shown = useMemo(
    () =>
      Object.values(scoped)
        .filter(
          (d) => !query || `${d.name} ${d.uniqueId}`.toLowerCase().includes(query.toLowerCase()),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [scoped, query],
  );

  const linkDevices = async (geofenceId, wanted, current) => {
    for (const deviceId of wanted.filter((x) => !current.includes(x))) {
      await fetchOrThrow('api/permissions', json('POST', { deviceId, geofenceId }));
    }
    for (const deviceId of current.filter((x) => !wanted.includes(x))) {
      await fetchOrThrow('api/permissions', json('DELETE', { deviceId, geofenceId }));
    }
  };

  // geofence enter / exit alerts are account-wide notification types (they cover every geofence)
  const syncAlerts = async () => {
    const wanted = ['web'];
    if (notificators.includes(WHATSAPP)) wanted.push(WHATSAPP);
    if (notificators.includes(PUSH)) wanted.push(PUSH);
    if (notificators.includes('sms')) wanted.push('sms');
    for (const [type, on] of [
      ['geofenceEnter', alerts.enter],
      ['geofenceExit', alerts.exit],
    ]) {
      const existing = notifications.find((n) => n.type === type);
      if (on && !existing) {
        await fetchOrThrow(
          'api/notifications',
          json('POST', {
            type,
            always: true,
            notificators: wanted.join(','),
            attributes: { xmSms: true },
          }),
        );
      } else if (!on && existing && existing.attributes?.xmSms) {
        await fetchOrThrow(`api/notifications/${existing.id}`, { method: 'DELETE' });
      }
    }
  };

  const save = useCatch(async () => {
    if (!deviceIds.length) {
      setMessage({ severity: 'warning', text: 'Choose at least one vehicle.' });
      return;
    }
    const finalName = name.trim() || `${devices[deviceIds[0]]?.name || 'Vehicle'} area`;
    const { ical, error } = buildCalendar(schedule, finalName);
    if (error) {
      setMessage({ severity: 'warning', text: error });
      return;
    }
    setSaving(true);
    try {
      let calendarId = geofence.calendarId || 0;
      if (ical) {
        const body = { name: `Geofence: ${finalName}`, data: toBase64(ical), attributes: {} };
        const response = calendarId
          ? await fetchOrThrow(
              `api/calendars/${calendarId}`,
              json('PUT', { ...body, id: calendarId }),
            )
          : await fetchOrThrow('api/calendars', json('POST', body));
        calendarId = (await response.json()).id;
      } else if (calendarId) {
        await fetchOrThrow(`api/calendars/${calendarId}`, { method: 'DELETE' }).catch(() => {});
        calendarId = 0;
      }
      const attributes = { ...(geofence.attributes || {}), xmSchedule: JSON.stringify(schedule) };
      if (paused) attributes.xmDevices = JSON.stringify(deviceIds);
      // engine cut-off when a vehicle leaves (the server does it, as in the app)
      if (cutOnExit) attributes.xmCutOnExit = true;
      else delete attributes.xmCutOnExit;
      const saved = await fetchOrThrow(
        `api/geofences/${geofence.id}`,
        json('PUT', { ...geofence, name: finalName, calendarId, attributes }),
      ).then((r) => r.json());
      if (!paused) await linkDevices(saved.id, deviceIds, linked);
      await syncAlerts();
      dispatch(geofencesActions.update([saved]));
      setGeofence(saved);
      setLinked(paused ? linked : deviceIds);
      setMessage({ severity: 'success', text: 'Geofence saved.' });
    } finally {
      setSaving(false);
    }
  });

  // pause = unlink the vehicles (kept in the geofence) so it stops working until resumed
  const togglePause = useCatch(async () => {
    const attributes = { ...(geofence.attributes || {}) };
    if (paused) {
      const ids = JSON.parse(attributes.xmDevices || '[]');
      delete attributes.xmPaused;
      delete attributes.xmDevices;
      const saved = await fetchOrThrow(
        `api/geofences/${geofence.id}`,
        json('PUT', { ...geofence, attributes }),
      ).then((r) => r.json());
      await linkDevices(geofence.id, ids, []);
      setGeofence(saved);
      setLinked(ids);
    } else {
      attributes.xmPaused = true;
      attributes.xmDevices = JSON.stringify(linked);
      const saved = await fetchOrThrow(
        `api/geofences/${geofence.id}`,
        json('PUT', { ...geofence, attributes }),
      ).then((r) => r.json());
      await linkDevices(geofence.id, [], linked);
      setGeofence(saved);
      setLinked([]);
    }
  });

  const remove = useCatch(async () => {
    if (!window.confirm(`Delete "${geofence.name}"?`)) return;
    await fetchOrThrow(`api/geofences/${geofence.id}`, { method: 'DELETE' });
    if (geofence.calendarId)
      await fetchOrThrow(`api/calendars/${geofence.calendarId}`, { method: 'DELETE' }).catch(
        () => {},
      );
    dispatch(geofencesActions.remove(geofence.id));
    navigate('/geofences');
  });

  let status = { label: 'Active', color: 'success' };
  if (paused) status = { label: 'Paused', color: 'default' };
  else if (isExpired(scheduleOf(geofence))) status = { label: 'Expired', color: 'warning' };
  else if (!linked.length) status = { label: 'No vehicle', color: 'warning' };

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'sharedGeofence']}>
      <Container maxWidth="md" sx={{ py: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {!geofence ? (
          <Typography color="textSecondary">Loading…</Typography>
        ) : (
          <>
            {message && (
              <Alert severity={message.severity} onClose={() => setMessage(null)}>
                {message.text}
              </Alert>
            )}
            <Card variant="outlined">
              <CardHeader
                title="Geofence"
                subheader="Draw or change the area on the Geofences map."
                action={<Chip label={status.label} color={status.color} sx={{ mt: 1 }} />}
              />
              <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  label="Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Home, Office, School…"
                />
                <Typography variant="body2" color="textSecondary">
                  {/^CIRCLE/i.test(geofence.area || '')
                    ? `Circle, radius ${Math.round(Number(/,\s*([\d.]+)\s*\)/.exec(geofence.area)?.[1] || 0))} m`
                    : 'Area drawn on the map'}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button variant="outlined" onClick={() => navigate('/geofences')}>
                    Show on the map
                  </Button>
                  <Button
                    variant="outlined"
                    color={paused ? 'success' : 'warning'}
                    onClick={togglePause}
                  >
                    {paused ? 'Resume' : 'Pause'}
                  </Button>
                  <Button variant="outlined" color="error" onClick={remove}>
                    Delete
                  </Button>
                </Box>
              </CardContent>
            </Card>

            <Card variant="outlined">
              <CardHeader
                title="Vehicles"
                subheader="The geofence works for the vehicles you select."
              />
              <CardContent>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Search vehicle or IMEI"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { md: '1fr 1fr', xs: '1fr' },
                    mt: 1,
                    maxHeight: 320,
                    overflow: 'auto',
                  }}
                >
                  {shown.map((d) => (
                    <FormControlLabel
                      key={d.id}
                      control={
                        <Checkbox
                          checked={deviceIds.includes(d.id)}
                          onChange={() =>
                            setDeviceIds((list) =>
                              list.includes(d.id)
                                ? list.filter((x) => x !== d.id)
                                : [...list, d.id],
                            )
                          }
                        />
                      }
                      label={`${d.name} • ${d.uniqueId}`}
                    />
                  ))}
                </Box>
              </CardContent>
            </Card>

            <Card variant="outlined">
              <CardHeader
                title="Schedule"
                subheader={`When the geofence is active. Now: ${describeSchedule(schedule)}`}
              />
              <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <ToggleButtonGroup
                  exclusive
                  value={schedule.mode}
                  onChange={(_, mode) => mode && setSchedule({ mode })}
                >
                  {modes.map(([value, label]) => (
                    <ToggleButton key={value} value={value}>
                      {label}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
                {schedule.mode === 'once' && (
                  <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 140px' }}>
                    <TextField
                      type="date"
                      label="Start date"
                      value={schedule.startDate}
                      onChange={(e) => setSchedule({ startDate: e.target.value })}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      type="time"
                      label="Time"
                      value={schedule.startTime}
                      onChange={(e) => setSchedule({ startTime: e.target.value })}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      type="date"
                      label="End date"
                      value={schedule.endDate}
                      onChange={(e) => setSchedule({ endDate: e.target.value })}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      type="time"
                      label="Time"
                      value={schedule.endTime}
                      onChange={(e) => setSchedule({ endTime: e.target.value })}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Box>
                )}
                {(schedule.mode === 'daily' || schedule.mode === 'days') && (
                  <>
                    {schedule.mode === 'days' && (
                      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {DAYS.map((day) => (
                          <Chip
                            key={day.value}
                            label={day.label}
                            color={schedule.days?.includes(day.value) ? 'primary' : 'default'}
                            onClick={() =>
                              setSchedule({
                                days: schedule.days?.includes(day.value)
                                  ? schedule.days.filter((x) => x !== day.value)
                                  : [...(schedule.days || []), day.value],
                              })
                            }
                          />
                        ))}
                      </Box>
                    )}
                    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
                      <TextField
                        type="time"
                        label="From (24 h)"
                        value={schedule.from}
                        onChange={(e) => setSchedule({ from: e.target.value })}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                      <TextField
                        type="time"
                        label="To (24 h)"
                        value={schedule.to}
                        onChange={(e) => setSchedule({ to: e.target.value })}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                    </Box>
                    <TextField
                      select
                      label="Repeat until"
                      value={schedule.ends ? 'date' : 'forever'}
                      onChange={(e) =>
                        setSchedule({ ends: e.target.value === 'date' ? schedule.endDate : '' })
                      }
                    >
                      <MenuItem value="forever">No end</MenuItem>
                      <MenuItem value="date">Until a date</MenuItem>
                    </TextField>
                    {schedule.ends ? (
                      <TextField
                        type="date"
                        label="Last day"
                        value={schedule.ends}
                        onChange={(e) => setSchedule({ ends: e.target.value })}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>

            {!limitCommands && (
              <Card variant="outlined">
                <CardHeader
                  title="Engine cut-off"
                  subheader="Stop the engine when the vehicle leaves this geofence (while the schedule is active)."
                />
                <CardContent>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={cutOnExit ? 'yes' : 'no'}
                    onChange={(_, value) => value && setCutOnExit(value === 'yes')}
                  >
                    <ToggleButton value="no">No</ToggleButton>
                    <ToggleButton value="yes" color="error">
                      Yes, cut the engine
                    </ToggleButton>
                  </ToggleButtonGroup>
                  {cutOnExit && (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                      For safety the engine is cut only when the vehicle is at 20 km/h or slower. If
                      the vehicle comes back inside first, nothing is cut. Use Engine Resume to
                      start it again.
                    </Alert>
                  )}
                </CardContent>
              </Card>
            )}

            <Card variant="outlined">
              <CardHeader
                title="Alerts"
                subheader="On the app, the website, WhatsApp and SMS. These settings apply to all geofences."
              />
              <CardContent>
                <FormControlLabel
                  control={
                    <Switch
                      checked={alerts.enter}
                      onChange={(e) => setAlerts({ ...alerts, enter: e.target.checked })}
                    />
                  }
                  label="Vehicle enters a geofence"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={alerts.exit}
                      onChange={(e) => setAlerts({ ...alerts, exit: e.target.checked })}
                    />
                  }
                  label="Vehicle leaves a geofence"
                />
              </CardContent>
            </Card>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
              <Button onClick={() => navigate('/geofences')}>Back</Button>
              <Button variant="contained" disabled={saving} onClick={save}>
                Save
              </Button>
            </Box>
          </>
        )}
      </Container>
    </PageLayout>
  );
};

export default XmGeofencePage;
