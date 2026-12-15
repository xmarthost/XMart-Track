import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import fetchOrThrow from '../common/util/fetchOrThrow';
import useScopedDevices from '../common/util/useScopedDevices';
import { geofencesActions } from '../store';

const RADII = [500, 1000, 2000, 5000, 10000, 20000, 50000];
const MAX_POINTS = 400;

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// the outer ring of a city boundary (the largest part of a multi-polygon), as Traccar WKT ("lat lon")
const boundaryWkt = (geojson) => {
  if (!geojson) return null;
  let rings = [];
  if (geojson.type === 'Polygon') rings = [geojson.coordinates[0]];
  else if (geojson.type === 'MultiPolygon') rings = geojson.coordinates.map((p) => p[0]);
  const ring = rings.sort((a, b) => b.length - a.length)[0];
  if (!ring || ring.length < 4) return null;
  const step = Math.ceil(ring.length / MAX_POINTS);
  const points = ring.filter((_, i) => i % step === 0);
  if (points[0] !== points[points.length - 1]) points.push(points[0]);
  return `POLYGON ((${points.map(([lon, lat]) => `${lat.toFixed(6)} ${lon.toFixed(6)}`).join(', ')}))`;
};

// City / area geofence: find a city or place, take a circle around it (or the city's own boundary),
// choose the vehicles and activate. The schedule, engine cut-off and alerts are set on the next page.
const CityAreaDialog = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const devices = useScopedDevices();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [place, setPlace] = useState(null);
  const [shape, setShape] = useState('circle');
  const [radius, setRadius] = useState(5000);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const vehicles = useMemo(
    () =>
      Object.values(devices)
        .filter(
          (d) => !filter || `${d.name} ${d.uniqueId}`.toLowerCase().includes(filter.toLowerCase()),
        )
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    [devices, filter],
  );

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=6&polygon_geojson=1&polygon_threshold=0.002&q=${encodeURIComponent(query.trim())}`,
      );
      setResults(await response.json());
    } catch {
      setError('Search failed. Check the internet connection and try again.');
    } finally {
      setSearching(false);
    }
  };

  const pick = (item) => {
    setPlace(item);
    setName(item.display_name.split(',')[0]);
    const hasBoundary = ['Polygon', 'MultiPolygon'].includes(item.geojson?.type);
    setShape(hasBoundary ? 'boundary' : 'circle');
  };

  const boundary = place ? boundaryWkt(place.geojson) : null;

  const create = async () => {
    if (!place) return;
    if (!chosen.length) {
      setError('Choose at least one vehicle.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const area =
        shape === 'boundary' && boundary
          ? boundary
          : `CIRCLE (${Number(place.lat)} ${Number(place.lon)}, ${radius})`;
      const geofence = await fetchOrThrow(
        'api/geofences',
        json('POST', {
          name: name.trim() || place.display_name.split(',')[0],
          area,
          attributes: {},
        }),
      ).then((r) => r.json());
      for (const deviceId of chosen) {
        await fetchOrThrow('api/permissions', json('POST', { deviceId, geofenceId: geofence.id }));
      }
      dispatch(geofencesActions.update([geofence]));
      onClose();
      navigate(`/settings/geofence/${geofence.id}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = (id) =>
    setChosen((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>City or area geofence</DialogTitle>
      <DialogContent
        sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}
      >
        <TextField
          label="Find a city, town or place"
          placeholder="e.g. Lahore, DHA Phase 6, Islamabad"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && search()}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  {searching ? (
                    <CircularProgress size={20} />
                  ) : (
                    <Button size="small" startIcon={<SearchIcon />} onClick={search}>
                      Find
                    </Button>
                  )}
                </InputAdornment>
              ),
            },
          }}
        />
        {results && !place && (
          <List
            dense
            sx={{
              border: 1,
              borderColor: 'divider',
              borderRadius: 1,
              maxHeight: 220,
              overflow: 'auto',
            }}
          >
            {results.length === 0 && (
              <Typography sx={{ p: 2 }} color="textSecondary">
                Nothing found. Try another spelling.
              </Typography>
            )}
            {results.map((item) => (
              <ListItemButton key={item.place_id} onClick={() => pick(item)}>
                <PlaceIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
                <ListItemText
                  primary={item.display_name.split(',')[0]}
                  secondary={item.display_name.split(',').slice(1).join(',').trim()}
                />
              </ListItemButton>
            ))}
          </List>
        )}
        {place && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Chip
                icon={<PlaceIcon />}
                label={place.display_name.split(',').slice(0, 2).join(',')}
                color="primary"
              />
              <Button size="small" onClick={() => setPlace(null)}>
                Change
              </Button>
            </Box>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={shape}
              onChange={(_, value) => value && setShape(value)}
            >
              <ToggleButton value="circle">Circle</ToggleButton>
              <ToggleButton value="boundary" disabled={!boundary}>
                City boundary
              </ToggleButton>
            </ToggleButtonGroup>
            {shape === 'circle' ? (
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {RADII.map((r) => (
                  <Chip
                    key={r}
                    label={r < 1000 ? `${r} m` : `${r / 1000} km`}
                    color={radius === r ? 'primary' : 'default'}
                    onClick={() => setRadius(r)}
                  />
                ))}
              </Box>
            ) : (
              <Typography variant="caption" color="textSecondary">
                The geofence follows the city&apos;s own border from the map.
              </Typography>
            )}
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  {`Vehicles (${chosen.length} chosen)`}
                </Typography>
                <Button size="small" onClick={() => setChosen(vehicles.map((d) => d.id))}>
                  All
                </Button>
                <Button size="small" onClick={() => setChosen([])}>
                  None
                </Button>
              </Box>
              <TextField
                size="small"
                fullWidth
                placeholder="Search vehicle"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <Box
                sx={{
                  maxHeight: 220,
                  overflow: 'auto',
                  mt: 1,
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                {vehicles.map((d) => (
                  <FormControlLabel
                    key={d.id}
                    control={
                      <Checkbox
                        size="small"
                        checked={chosen.includes(d.id)}
                        onChange={() => toggle(d.id)}
                      />
                    }
                    label={`${d.name} • ${d.uniqueId}`}
                  />
                ))}
              </Box>
            </Box>
          </>
        )}
        {error && <Alert severity="warning">{error}</Alert>}
        <Typography variant="caption" color="textSecondary">
          Next page: schedule (always / one time / daily / days), engine cut-off when leaving, and
          alerts.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!place || saving} onClick={create}>
          Create & activate
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CityAreaDialog;
