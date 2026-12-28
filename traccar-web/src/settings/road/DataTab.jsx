import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import UploadIcon from '@mui/icons-material/Upload';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  CITIES,
  DRIVER_FEATURES,
  OWNER_FEATURES,
  ROAD_TYPES,
  formatTime,
  roadFetch,
} from './roadApi';

const PROVIDERS = [
  ['fleet', 'Own fleet (free)'],
  ['tomtom', 'TomTom (paid)'],
  ['google', 'Google (paid)'],
];

const STAT_LABELS = [
  ['cameras', 'Cameras'],
  ['points', 'All points'],
  ['reports', 'Pending reports'],
  ['broadcasts', 'Broadcasts'],
  ['version', 'Data version'],
  ['trafficCallsThisMonth', 'Traffic calls this month'],
];

const Message = ({ value, onClose }) =>
  value ? (
    <Alert severity={value.severity} onClose={onClose} sx={{ mt: 1 }}>
      {value.text}
    </Alert>
  ) : null;

const StatsCard = ({ stats, error, onReload }) => (
  <Card>
    <CardHeader
      title="Statistics"
      action={
        <Button startIcon={<RefreshIcon />} onClick={onReload}>
          Reload
        </Button>
      }
    />
    <CardContent>
      {error && <Alert severity="error">{error}</Alert>}
      {stats && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: 2,
          }}
        >
          {[
            ...STAT_LABELS,
            ...Object.keys(stats)
              .filter((key) => !STAT_LABELS.some(([k]) => k === key))
              .map((key) => [key, key]),
          ].map(([key, label]) => (
            <Paper key={key} variant="outlined" sx={{ p: 1.5 }}>
              <Typography variant="caption" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="h6">
                {typeof stats[key] === 'object'
                  ? JSON.stringify(stats[key])
                  : String(stats[key] ?? '-')}
              </Typography>
            </Paper>
          ))}
        </Box>
      )}
    </CardContent>
  </Card>
);

const SettingsCard = () => {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setError(null);
    try {
      const result = await roadFetch('/settings');
      setSettings(result && typeof result === 'object' ? result : {});
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const set = (name, value) => setSettings((s) => ({ ...s, [name]: value }));

  const off = new Set(settings?.serverOff || []);
  const toggleFeature = (feature, on) => {
    const next = new Set(off);
    if (on) next.delete(feature);
    else next.add(feature);
    set('serverOff', [...next]);
  };

  const defaults = settings?.defaults || {};
  const roadTypes = [...new Set([...ROAD_TYPES, ...Object.keys(defaults)])];
  const setDefault = (roadType, index, value) => {
    const current = [...(defaults[roadType] || [0, 0])];
    current[index] = value === '' ? '' : Number(value);
    set('defaults', { ...defaults, [roadType]: current });
  };

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { hasTrafficKey, ...rest } = settings;
      const cleanDefaults = {};
      Object.entries(rest.defaults || {}).forEach(([roadType, value]) => {
        const car = Number(value?.[0]) || 0;
        const heavy = Number(value?.[1]) || 0;
        if (car || heavy) cleanDefaults[roadType] = [car, heavy || car];
      });
      const body = {
        ...rest,
        defaults: cleanDefaults,
        tolerance: Number(rest.tolerance) || 0,
        monthlyCap: Number(rest.monthlyCap) || 0,
        trafficKey: key.trim(),
      };
      const result = await roadFetch('/settings', { method: 'PUT', body });
      if (result && typeof result === 'object') {
        setSettings(result);
      } else {
        setSettings({
          ...body,
          trafficKey: '',
          hasTrafficKey: hasTrafficKey || Boolean(key.trim()),
        });
      }
      setKey('');
      setMessage({ severity: 'success', text: 'Settings saved' });
    } catch (e) {
      setMessage({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const featureSwitches = (list) => (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
        gap: 0.5,
      }}
    >
      {list.map(([feature, label]) => (
        <FormControlLabel
          key={feature}
          control={
            <Switch
              size="small"
              checked={!off.has(feature)}
              onChange={(e) => toggleFeature(feature, e.target.checked)}
            />
          }
          label={label}
        />
      ))}
    </Box>
  );

  return (
    <Card>
      <CardHeader
        title="Server settings (all accounts)"
        subheader="Switching a feature off here stops it for every account. Each account can also switch features off for itself in the app."
      />
      <CardContent>
        {error && <Alert severity="error">{error}</Alert>}
        {settings && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
              <TextField
                size="small"
                type="number"
                label="Speed tolerance km/h"
                helperText="Over the limit before 'over speed'"
                value={settings.tolerance ?? 5}
                onChange={(e) => set('tolerance', e.target.value)}
              />
              <TextField
                size="small"
                label="Active data version"
                value={settings.dataVersion ?? ''}
                slotProps={{ input: { readOnly: true } }}
                helperText="Change it in Data versions below"
              />
            </Stack>

            <Typography variant="subtitle2">Driver features</Typography>
            {featureSwitches(DRIVER_FEATURES)}
            <Typography variant="subtitle2">Owner features</Typography>
            {featureSwitches(OWNER_FEATURES)}

            <Typography variant="subtitle2">Default limits by road type (km/h)</Typography>
            <Typography variant="caption" color="text.secondary">
              Used only where the speed limit table and OpenStreetMap have nothing. Empty = not set.
            </Typography>
            <TableContainer component={Paper} variant="outlined" sx={{ maxWidth: 480 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Road type</TableCell>
                    <TableCell>Car</TableCell>
                    <TableCell>Heavy</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {roadTypes.map((roadType) => (
                    <TableRow key={roadType}>
                      <TableCell>{roadType}</TableCell>
                      {[0, 1].map((index) => (
                        <TableCell key={index} sx={{ py: 0.25 }}>
                          <TextField
                            variant="standard"
                            type="number"
                            size="small"
                            value={defaults[roadType]?.[index] || ''}
                            onChange={(e) => setDefault(roadType, index, e.target.value)}
                            sx={{ width: 80 }}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            <Typography variant="subtitle2">Traffic (rush ahead / other route)</Typography>
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
              <TextField
                select
                size="small"
                label="Traffic provider"
                value={settings.trafficProvider || 'fleet'}
                onChange={(e) => set('trafficProvider', e.target.value)}
                sx={{ minWidth: 200 }}
              >
                {PROVIDERS.map(([value, label]) => (
                  <MenuItem key={value} value={value}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                type="password"
                autoComplete="new-password"
                label="Traffic API key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                helperText={
                  settings.hasTrafficKey
                    ? 'Key saved. Leave empty to keep it.'
                    : 'No key saved. Needed for TomTom / Google.'
                }
                sx={{ minWidth: 260 }}
              />
              <TextField
                size="small"
                type="number"
                label="Monthly paid call cap"
                helperText="0 = no paid calls"
                value={settings.monthlyCap ?? 0}
                onChange={(e) => set('monthlyCap', e.target.value)}
              />
            </Stack>
            {settings.hasTrafficKey && (
              <Box>
                <Chip color="success" size="small" label="Key saved" />
              </Box>
            )}
            <Box>
              <Button variant="contained" startIcon={<SaveIcon />} onClick={save} disabled={busy}>
                Save settings
              </Button>
            </Box>
          </Stack>
        )}
        <Message value={message} onClose={() => setMessage(null)} />
      </CardContent>
    </Card>
  );
};

const DataTab = () => {
  const [versions, setVersions] = useState([]);
  const [versionsError, setVersionsError] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState(null);
  const [message, setMessage] = useState(null);
  const [city, setCity] = useState('Lahore');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadVersions = async () => {
    setVersionsError(null);
    try {
      const result = await roadFetch('/versions');
      setVersions(Array.isArray(result) ? result : []);
    } catch (e) {
      setVersionsError(e.message);
    }
  };

  const loadStats = async () => {
    setStatsError(null);
    try {
      setStats(await roadFetch('/stats'));
    } catch (e) {
      setStatsError(e.message);
    }
  };

  useEffect(() => {
    loadVersions();
    loadStats();
  }, []);

  const activate = async (version) => {
    if (!window.confirm(`Use camera data version ${version}?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await roadFetch(`/versions/${encodeURIComponent(version)}/activate`, { method: 'POST' });
      setMessage({ severity: 'success', text: `Version ${version} is active` });
      loadVersions();
      loadStats();
    } catch (e) {
      setMessage({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const runImport = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await file.text();
      const result = await roadFetch(`/import?city=${encodeURIComponent(city.trim())}`, {
        method: 'POST',
        body: text,
        contentType: 'text/csv',
      });
      setMessage({
        severity: 'success',
        text: result?.version
          ? `Imported ${result.count ?? '?'} cameras as data version ${result.version}`
          : 'Imported',
      });
      setFile(null);
      loadVersions();
      loadStats();
    } catch (e) {
      setMessage({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <StatsCard stats={stats} error={statsError} onReload={loadStats} />

      <Card>
        <CardHeader
          title="Camera data versions"
          subheader="Each import makes a new version. Go back to an older one if a new file was wrong."
        />
        <CardContent>
          {versionsError && <Alert severity="error">{versionsError}</Alert>}
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Version</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Points</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {versions.map((v) => (
                  <TableRow key={v.version} selected={Boolean(v.active)}>
                    <TableCell>{v.version}</TableCell>
                    <TableCell>
                      {typeof v.date === 'number' ? formatTime(v.date) : v.date}
                    </TableCell>
                    <TableCell>{v.count}</TableCell>
                    <TableCell align="right">
                      {v.active ? (
                        <Chip size="small" color="success" label="Active" />
                      ) : (
                        <Button size="small" disabled={busy} onClick={() => activate(v.version)}>
                          Activate
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!versions.length && !versionsError && (
                  <TableRow>
                    <TableCell colSpan={4}>No versions yet</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <Typography variant="subtitle2" sx={{ mt: 3 }}>
            Import camera CSV
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
            Columns: no,status,lat,lon,cameras_seen,photo_date,source,photo_id,photo_link (rows with
            status &quot;no&quot; or &quot;rejected&quot; are skipped).
          </Typography>
          <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
            <TextField
              size="small"
              label="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              select
              sx={{ minWidth: 150 }}
            >
              {CITIES.filter((c) => c !== 'Motorway').map((c) => (
                <MenuItem key={c} value={c}>
                  {c}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="outlined" component="label">
              Choose CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                hidden
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
            </Button>
            <Typography variant="body2">{file ? file.name : 'No file chosen'}</Typography>
            <Button
              variant="contained"
              startIcon={<UploadIcon />}
              disabled={!file || busy}
              onClick={runImport}
            >
              Import
            </Button>
          </Stack>
          <Message value={message} onClose={() => setMessage(null)} />
        </CardContent>
      </Card>

      <SettingsCard />
    </Stack>
  );
};

export default DataTab;
