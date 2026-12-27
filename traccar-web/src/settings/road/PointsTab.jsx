import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AddLocationAltIcon from '@mui/icons-material/AddLocationAlt';
import RefreshIcon from '@mui/icons-material/Refresh';
import RoadMap from './RoadMap';
import { CITIES, POINT_TYPES, formatTime, roadFetch, typeColor, typeLabel } from './roadApi';

const KINDS = ['pole', 'gantry', 'dome'];

const emptyPoint = (latitude, longitude) => ({
  type: 'camera',
  kind: 'pole',
  latitude,
  longitude,
  heading: -1,
  limit: 0,
  important: false,
  active: true,
  city: 'Lahore',
  name: '',
  note: '',
});

const round = (v) => Math.round(Number(v) * 1e6) / 1e6;

const PointForm = ({ point, onChange, onSave, onDelete, onCancel, moving, setMoving, busy }) => {
  const [photoOk, setPhotoOk] = useState(true);
  const [photoKey, setPhotoKey] = useState(0);
  const [uploadText, setUploadText] = useState(null);
  const isNew = !point.id;
  const both = Number(point.heading) < 0;
  const set = (key, value) => onChange({ ...point, [key]: value });

  useEffect(() => {
    setPhotoOk(true);
    setUploadText(null);
  }, [point.id]);

  const uploadPhoto = async (file) => {
    if (!file) return;
    setUploadText({ severity: 'info', text: 'Uploading photo…' });
    try {
      await roadFetch(`/points/${encodeURIComponent(point.id)}/photo`, {
        method: 'POST',
        body: file,
        contentType: 'image/jpeg',
      });
      setUploadText({ severity: 'success', text: 'Photo saved' });
      setPhotoOk(true);
      setPhotoKey((k) => k + 1);
    } catch (error) {
      setUploadText({ severity: 'error', text: error.message });
    }
  };

  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {isNew ? 'New point' : `Point ${point.id}`}
      </Typography>
      {!isNew && (
        <Typography variant="caption" color="text.secondary">
          {[point.source && `source: ${point.source}`, point.added && formatTime(point.added)]
            .filter(Boolean)
            .join(' · ')}
        </Typography>
      )}
      <TextField
        select
        size="small"
        label="Type"
        value={point.type || ''}
        onChange={(e) => set('type', e.target.value)}
      >
        {POINT_TYPES.map((t) => (
          <MenuItem key={t.key} value={t.key}>
            {t.label}
          </MenuItem>
        ))}
      </TextField>
      {point.type === 'camera' && (
        <TextField
          select
          size="small"
          label="Kind"
          value={point.kind || ''}
          onChange={(e) => set('kind', e.target.value)}
        >
          <MenuItem value="">-</MenuItem>
          {KINDS.map((k) => (
            <MenuItem key={k} value={k}>
              {k}
            </MenuItem>
          ))}
        </TextField>
      )}
      <Stack direction="row" spacing={1} alignItems="center">
        <FormControlLabel
          control={
            <Checkbox
              checked={both}
              onChange={(e) => set('heading', e.target.checked ? -1 : 0)}
              size="small"
            />
          }
          label="Both directions"
        />
        {!both && (
          <TextField
            size="small"
            type="number"
            label="Heading °"
            value={point.heading}
            onChange={(e) => set('heading', Math.max(0, Math.min(359, Number(e.target.value))))}
            sx={{ width: 120 }}
          />
        )}
      </Stack>
      <TextField
        size="small"
        type="number"
        label="Speed limit km/h (0 = road limit)"
        value={point.limit ?? 0}
        onChange={(e) => set('limit', Math.max(0, Number(e.target.value)))}
      />
      <Stack direction="row" spacing={1} flexWrap="wrap">
        <FormControlLabel
          control={
            <Switch
              checked={Boolean(point.important)}
              onChange={(e) => set('important', e.target.checked)}
            />
          }
          label="Important (always told)"
        />
        <FormControlLabel
          control={
            <Switch
              checked={point.active !== false}
              onChange={(e) => set('active', e.target.checked)}
            />
          }
          label="Active"
        />
      </Stack>
      <TextField
        select
        size="small"
        label="City"
        value={point.city || ''}
        onChange={(e) => set('city', e.target.value)}
      >
        <MenuItem value="">-</MenuItem>
        {CITIES.map((c) => (
          <MenuItem key={c} value={c}>
            {c}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        size="small"
        label="Name"
        value={point.name || ''}
        onChange={(e) => set('name', e.target.value)}
      />
      <TextField
        size="small"
        label="Note"
        multiline
        minRows={2}
        value={point.note || ''}
        onChange={(e) => set('note', e.target.value)}
      />
      <Box>
        <Typography variant="body2">
          {round(point.latitude)}, {round(point.longitude)}
        </Typography>
        <Button
          size="small"
          variant={moving ? 'contained' : 'outlined'}
          onClick={() => setMoving(!moving)}
          sx={{ mt: 0.5 }}
        >
          {moving ? 'Click the map for the new place…' : 'Move here (click map)'}
        </Button>
        {!isNew && (
          <Typography variant="caption" display="block" color="text.secondary">
            You can also drag the selected point on the map.
          </Typography>
        )}
      </Box>
      {!isNew && (
        <Box>
          {photoOk && (point.photo || photoKey > 0) && (
            <Box
              component="img"
              key={photoKey}
              src={`api/xmart/road/photo/${encodeURIComponent(point.id)}?v=${photoKey}`}
              alt="Point"
              onError={() => setPhotoOk(false)}
              sx={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 1 }}
            />
          )}
          {!photoOk && (
            <Typography variant="caption" color="text.secondary">
              Photo not available
            </Typography>
          )}
          <Button size="small" component="label" sx={{ mt: 0.5 }}>
            Upload photo (JPEG)
            <input
              type="file"
              accept="image/jpeg"
              hidden
              onChange={(e) => {
                uploadPhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </Button>
          {uploadText && (
            <Alert severity={uploadText.severity} sx={{ mt: 1 }}>
              {uploadText.text}
            </Alert>
          )}
        </Box>
      )}
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={onSave} disabled={busy}>
          {isNew ? 'Add' : 'Save'}
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        {!isNew && (
          <Button color="error" onClick={onDelete} disabled={busy} sx={{ ml: 'auto' }}>
            Delete
          </Button>
        )}
      </Stack>
    </Stack>
  );
};

const PointsTab = () => {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [focus, setFocus] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await roadFetch(showInactive ? '/points?all=true' : '/points');
      setPoints(Array.isArray(result) ? result : []);
      setFitKey((k) => k + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [showInactive]);

  const counts = useMemo(() => {
    const result = {};
    points.forEach((p) => {
      if (showInactive || p.active !== false) result[p.type] = (result[p.type] || 0) + 1;
    });
    return result;
  }, [points, showInactive]);

  const cities = useMemo(
    () => [...new Set([...CITIES, ...points.map((p) => p.city).filter(Boolean)])],
    [points],
  );

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return points
      .filter((p) => showInactive || p.active !== false)
      .filter((p) => !type || p.type === type)
      .filter((p) => !city || p.city === city)
      .filter(
        (p) =>
          !query ||
          String(p.id || '')
            .toLowerCase()
            .includes(query) ||
          String(p.name || '')
            .toLowerCase()
            .includes(query),
      )
      .map((p) => (edit && edit.id && p.id === edit.id ? { ...p, ...edit } : p));
  }, [points, showInactive, type, city, search, edit]);

  const runSearch = () => {
    const query = search.trim().toLowerCase();
    if (!query) return;
    const found =
      points.find((p) => String(p.id).toLowerCase() === query) ||
      points.find((p) => String(p.id).toLowerCase().includes(query));
    if (found) {
      setEdit({ ...found });
      setAdding(false);
      setFocus({ latitude: found.latitude, longitude: found.longitude });
    } else {
      setNotice({ severity: 'warning', text: `No point with id "${search}"` });
    }
  };

  const onMapClick = (latitude, longitude) => {
    if (adding) {
      setEdit(emptyPoint(round(latitude), round(longitude)));
      setAdding(false);
      setMoving(false);
    } else if (moving && edit) {
      setEdit({ ...edit, latitude: round(latitude), longitude: round(longitude) });
      setMoving(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const body = {
        ...edit,
        heading: Number(edit.heading),
        limit: Number(edit.limit) || 0,
        latitude: Number(edit.latitude),
        longitude: Number(edit.longitude),
      };
      if (edit.id) {
        const saved = await roadFetch(`/points/${encodeURIComponent(edit.id)}`, {
          method: 'PUT',
          body,
        });
        const result = saved && typeof saved === 'object' ? saved : body;
        setPoints((list) => list.map((p) => (p.id === edit.id ? result : p)));
        setEdit({ ...result });
        setNotice({ severity: 'success', text: `Point ${edit.id} saved` });
      } else {
        const saved = await roadFetch('/points', { method: 'POST', body });
        const result = saved && typeof saved === 'object' ? saved : body;
        setPoints((list) => [...list, result]);
        setEdit(result.id ? { ...result } : null);
        setNotice({ severity: 'success', text: `Point ${result.id || ''} added` });
      }
    } catch (e) {
      setNotice({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Switch off point ${edit.id}? It will no longer be spoken.`)) return;
    setBusy(true);
    setNotice(null);
    try {
      await roadFetch(`/points/${encodeURIComponent(edit.id)}`, { method: 'DELETE' });
      setPoints((list) => list.map((p) => (p.id === edit.id ? { ...p, active: false } : p)));
      setNotice({ severity: 'success', text: `Point ${edit.id} switched off` });
      setEdit(null);
    } catch (e) {
      setNotice({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
        <TextField
          select
          size="small"
          label="Type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All types</MenuItem>
          {POINT_TYPES.map((t) => (
            <MenuItem key={t.key} value={t.key}>
              {t.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="City"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          sx={{ minWidth: 140 }}
        >
          <MenuItem value="">All cities</MenuItem>
          {cities.map((c) => (
            <MenuItem key={c} value={c}>
              {c}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="Search id / name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runSearch()}
        />
        <Button size="small" onClick={runSearch}>
          Find
        </Button>
        <FormControlLabel
          control={
            <Checkbox
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              size="small"
            />
          }
          label="Show switched off"
        />
        <Button
          variant={adding ? 'contained' : 'outlined'}
          startIcon={<AddLocationAltIcon />}
          onClick={() => {
            setAdding(!adding);
            setMoving(false);
          }}
        >
          {adding ? 'Click the map…' : 'Add point'}
        </Button>
        <Button startIcon={<RefreshIcon />} onClick={load} disabled={loading}>
          Reload
        </Button>
        {loading && <CircularProgress size={20} />}
      </Stack>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Chip
          label={`All: ${total}`}
          variant={type ? 'outlined' : 'filled'}
          onClick={() => setType('')}
        />
        {Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([key, count]) => (
            <Chip
              key={key}
              label={`${typeLabel(key)}: ${count}`}
              onClick={() => setType(type === key ? '' : key)}
              variant={type === key ? 'filled' : 'outlined'}
              sx={{ borderColor: typeColor(key), '& .MuiChip-label': { color: typeColor(key) } }}
            />
          ))}
        <Typography variant="caption" sx={{ alignSelf: 'center' }} color="text.secondary">
          Black ring = important camera · faded = switched off
        </Typography>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}
      <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', md: 'row' } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RoadMap
            height="calc(100vh - 320px)"
            points={visible}
            selectedId={edit?.id}
            draft={edit && !edit.id ? edit : null}
            onPointClick={(p) => {
              if (adding || moving) return;
              setEdit({ ...p });
            }}
            onMapClick={onMapClick}
            draggableId={edit?.id}
            onDragEnd={(latitude, longitude) =>
              setEdit((e) =>
                e ? { ...e, latitude: round(latitude), longitude: round(longitude) } : e,
              )
            }
            pickMode={adding || moving}
            fitKey={fitKey}
            focus={focus}
          />
        </Box>
        <Card sx={{ width: { xs: '100%', md: 340 }, flexShrink: 0, alignSelf: 'flex-start' }}>
          <CardContent>
            {edit ? (
              <PointForm
                point={edit}
                onChange={setEdit}
                onSave={save}
                onDelete={remove}
                onCancel={() => {
                  setEdit(null);
                  setMoving(false);
                }}
                moving={moving}
                setMoving={setMoving}
                busy={busy}
              />
            ) : (
              <Typography variant="body2" color="text.secondary">
                Click a point on the map to edit it, or press &quot;Add point&quot; and click the
                map to add a new camera / breaker / school etc. Changes are used by the voice at
                once.
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>
    </Stack>
  );
};

export default PointsTab;
