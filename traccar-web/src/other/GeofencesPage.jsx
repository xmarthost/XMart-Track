import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  TextField,
  Toolbar,
  Typography,
} from '@mui/material';
import AddLocationAltIcon from '@mui/icons-material/AddLocationAlt';
import LocationCityIcon from '@mui/icons-material/LocationCity';
import CityAreaDialog from './CityAreaDialog';
import Tooltip from '@mui/material/Tooltip';
import { makeStyles } from 'tss-react/mui';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { useNavigate } from 'react-router-dom';
import MapView from '../map/core/MapView';
import MapCurrentLocation from '../map/MapCurrentLocation';
import MapGeofenceEdit from '../map/draw/MapGeofenceEdit';
import GeofencesList from './GeofencesList';
import { useTranslation } from '../common/components/LocalizationProvider';
import MapGeocoder from '../map/control/MapGeocoder';
import { messagesActions } from '../store';
import MapScale from '../map/MapScale';
import BackIcon from '../common/components/BackIcon';
import fetchOrThrow from '../common/util/fetchOrThrow';
import useScopedDevices from '../common/util/useScopedDevices';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  content: {
    flexGrow: 1,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'row',
    [theme.breakpoints.down('sm')]: {
      flexDirection: 'column-reverse',
    },
  },
  drawer: {
    display: 'flex',
    flexDirection: 'column',
    [theme.breakpoints.up('sm')]: {
      width: theme.dimensions.drawerWidthDesktop,
    },
    [theme.breakpoints.down('sm')]: {
      height: theme.dimensions.drawerHeightPhone,
    },
  },
  mapContainer: {
    flexGrow: 1,
  },
  title: {
    flexGrow: 1,
  },
  fileInput: {
    display: 'none',
  },
}));

const GeofencesPage = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();

  const [selectedGeofenceId, setSelectedGeofenceId] = useState();
  // XMart: like the app, a circle around a vehicle in two clicks (vehicle + radius)
  const devices = useScopedDevices();
  const positions = useSelector((state) => state.session.positions);
  const [circleOpen, setCircleOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [circle, setCircle] = useState({ deviceId: '', radius: 200, name: '' });
  const createCircle = async () => {
    const position = positions[circle.deviceId];
    const device = devices[circle.deviceId];
    if (!position) {
      dispatch(messagesActions.push('This vehicle has no location yet.'));
      return;
    }
    try {
      const response = await fetchOrThrow('api/geofences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: circle.name.trim() || `${device.name} area`,
          area: `CIRCLE (${position.latitude} ${position.longitude}, ${circle.radius})`,
          attributes: {},
        }),
      });
      const item = await response.json();
      await fetchOrThrow('api/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: Number(circle.deviceId), geofenceId: item.id }),
      });
      setCircleOpen(false);
      navigate(`/settings/geofence/${item.id}`);
    } catch (error) {
      dispatch(messagesActions.push(error.message));
    }
  };

  const handleFile = (event) => {
    const files = Array.from(event.target.files);
    const [file] = files;
    const reader = new FileReader();
    reader.onload = async () => {
      const xml = new DOMParser().parseFromString(reader.result, 'text/xml');
      const segment = xml.getElementsByTagName('trkseg')[0];
      const coordinates = Array.from(segment.getElementsByTagName('trkpt'))
        .map((point) => `${point.getAttribute('lat')} ${point.getAttribute('lon')}`)
        .join(', ');
      const area = `LINESTRING (${coordinates})`;
      const newItem = { name: t('sharedGeofence'), area };
      try {
        const response = await fetchOrThrow('api/geofences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newItem),
        });
        const item = await response.json();
        navigate(`/settings/geofence/${item.id}`);
      } catch (error) {
        dispatch(messagesActions.push(error.message));
      }
    };
    reader.onerror = (event) => {
      dispatch(messagesActions.push(event.target.error));
    };
    reader.readAsText(file);
  };

  return (
    <div className={classes.root}>
      <div className={classes.content}>
        <Paper square className={classes.drawer}>
          <Toolbar>
            <IconButton edge="start" sx={{ mr: 2 }} onClick={() => navigate(-1)}>
              <BackIcon />
            </IconButton>
            <Typography variant="h6" className={classes.title}>
              {t('sharedGeofences')}
            </Typography>
            <Tooltip title="City or area: find a city, circle or border, choose vehicles">
              <IconButton color="primary" onClick={() => setCityOpen(true)}>
                <LocationCityIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Circle around a vehicle">
              <IconButton onClick={() => setCircleOpen(true)}>
                <AddLocationAltIcon />
              </IconButton>
            </Tooltip>
            <label htmlFor="upload-gpx">
              <input
                accept=".gpx"
                id="upload-gpx"
                type="file"
                className={classes.fileInput}
                onChange={handleFile}
              />
              <IconButton edge="end" component="span" onClick={() => {}}>
                <Tooltip title={t('sharedUpload')}>
                  <UploadFileIcon />
                </Tooltip>
              </IconButton>
            </label>
          </Toolbar>
          <Divider />
          <GeofencesList onGeofenceSelected={setSelectedGeofenceId} />
        </Paper>
        <div className={classes.mapContainer}>
          <MapView>
            <MapGeofenceEdit selectedGeofenceId={selectedGeofenceId} />
          </MapView>
          <MapScale />
          <MapCurrentLocation />
          <MapGeocoder />
        </div>
      </div>
      {cityOpen && <CityAreaDialog open onClose={() => setCityOpen(false)} />}
      <Dialog open={circleOpen} onClose={() => setCircleOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Circle around a vehicle</DialogTitle>
        <DialogContent
          sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}
        >
          <TextField
            select
            label="Vehicle"
            value={circle.deviceId}
            onChange={(e) => setCircle({ ...circle, deviceId: e.target.value })}
          >
            {Object.values(devices)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((d) => (
                <MenuItem key={d.id} value={d.id} disabled={!positions[d.id]}>
                  {`${d.name}${positions[d.id] ? '' : ' (no location yet)'}`}
                </MenuItem>
              ))}
          </TextField>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[100, 200, 500, 1000, 3000].map((r) => (
              <Chip
                key={r}
                label={r < 1000 ? `${r} m` : `${r / 1000} km`}
                color={circle.radius === r ? 'primary' : 'default'}
                onClick={() => setCircle({ ...circle, radius: r })}
              />
            ))}
          </div>
          <TextField
            label="Name"
            placeholder="Home, Office, School…"
            value={circle.name}
            onChange={(e) => setCircle({ ...circle, name: e.target.value })}
          />
          <Typography variant="caption" color="textSecondary">
            Next: choose the vehicles, the schedule, engine cut-off and the alerts. A whole city:
            use the city button. Other shapes: draw them with the tools at the top of the map.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCircleOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!circle.deviceId} onClick={createCircle}>
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
};

export default GeofencesPage;
