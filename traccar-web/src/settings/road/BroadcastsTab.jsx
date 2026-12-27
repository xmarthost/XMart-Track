import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import RefreshIcon from '@mui/icons-material/Refresh';
import CampaignIcon from '@mui/icons-material/Campaign';
import RoadMap from './RoadMap';
import { formatTime, roadFetch, typeColor, typeLabel } from './roadApi';

const TYPES = ['closure', 'fog', 'danger'];

const round = (v) => Math.round(Number(v) * 1e6) / 1e6;

const BroadcastsTab = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [focus, setFocus] = useState(null);
  const [form, setForm] = useState({
    type: 'closure',
    message: '',
    radius: 500,
    hours: 6,
    latitude: null,
    longitude: null,
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await roadFetch('/broadcasts');
      setItems(Array.isArray(result) ? result : []);
      setFitKey((k) => k + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const draft = form.latitude != null ? form : null;
  const areas = useMemo(
    () => [...items, ...(draft ? [{ ...draft, color: '#00c853' }] : [])],
    [items, draft],
  );

  const send = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const hours = Number(form.hours) || 0;
      const body = {
        type: form.type,
        message: form.message.trim(),
        radius: Math.max(0, Number(form.radius) || 0),
        latitude: form.latitude,
        longitude: form.longitude,
        heading: -1,
        active: true,
        source: 'admin',
        expires: hours > 0 ? Date.now() + hours * 3600 * 1000 : 0,
      };
      const saved = await roadFetch('/broadcasts', { method: 'POST', body });
      setItems((list) => [...list, saved && typeof saved === 'object' ? saved : body]);
      setForm((f) => ({ ...f, message: '', latitude: null, longitude: null }));
      setNotice({ severity: 'success', text: 'Broadcast sent. Drivers near the place hear it.' });
    } catch (e) {
      setNotice({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item) => {
    if (!window.confirm('Delete this broadcast?')) return;
    setNotice(null);
    try {
      await roadFetch(`/broadcasts/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setItems((list) => list.filter((i) => i.id !== item.id));
    } catch (e) {
      setNotice({ severity: 'error', text: e.message });
    }
  };

  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}
      <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', md: 'row' } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RoadMap
            height="calc(100vh - 280px)"
            points={items}
            areas={areas}
            draft={draft}
            pickMode
            onMapClick={(latitude, longitude) => {
              set('latitude', round(latitude));
              set('longitude', round(longitude));
            }}
            onPointClick={(item) => setFocus({ ...item })}
            fitKey={fitKey}
            focus={focus}
          />
        </Box>
        <Stack spacing={2} sx={{ width: { xs: '100%', md: 360 }, flexShrink: 0 }}>
          <Card>
            <CardContent>
              <Stack spacing={1.5}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  New broadcast
                </Typography>
                <TextField
                  select
                  size="small"
                  label="Type"
                  value={form.type}
                  onChange={(e) => set('type', e.target.value)}
                >
                  {TYPES.map((t) => (
                    <MenuItem key={t} value={t}>
                      {typeLabel(t)}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  label="Message (spoken as written)"
                  multiline
                  minRows={2}
                  value={form.message}
                  onChange={(e) => set('message', e.target.value)}
                  helperText="Roman Urdu or Urdu, e.g. Canal Road band hai, Mall Road istemal karein"
                />
                <TextField
                  size="small"
                  type="number"
                  label="Radius (m)"
                  value={form.radius}
                  onChange={(e) => set('radius', e.target.value)}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Expires in hours (0 = never)"
                  value={form.hours}
                  onChange={(e) => set('hours', e.target.value)}
                />
                <Typography variant="body2" color={draft ? 'text.primary' : 'warning.main'}>
                  {draft
                    ? `Place: ${form.latitude}, ${form.longitude}`
                    : 'Click the map to choose the place'}
                </Typography>
                <Button
                  variant="contained"
                  startIcon={<CampaignIcon />}
                  disabled={busy || !draft || !form.message.trim()}
                  onClick={send}
                >
                  Send broadcast
                </Button>
              </Stack>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={1}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, flex: 1 }}>
                  Active broadcasts: {items.length}
                </Typography>
                {loading && <CircularProgress size={18} />}
                <IconButton size="small" onClick={load}>
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Stack>
              <List dense>
                {items.map((item) => (
                  <ListItem
                    key={item.id}
                    disableGutters
                    secondaryAction={
                      <IconButton edge="end" size="small" onClick={() => remove(item)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    }
                    onClick={() => setFocus({ ...item })}
                    sx={{ cursor: 'pointer' }}
                  >
                    <ListItemText
                      primary={
                        <>
                          <Chip
                            size="small"
                            label={typeLabel(item.type)}
                            sx={{ bgcolor: typeColor(item.type), color: '#fff', mr: 1 }}
                          />
                          {item.message}
                        </>
                      }
                      secondary={`${item.radius || 0} m · ${
                        item.expires ? `until ${formatTime(item.expires)}` : 'no end'
                      }`}
                    />
                  </ListItem>
                ))}
                {!loading && !items.length && (
                  <Typography variant="body2" color="text.secondary">
                    No active broadcasts.
                  </Typography>
                )}
              </List>
            </CardContent>
          </Card>
        </Stack>
      </Box>
    </Stack>
  );
};

export default BroadcastsTab;
