import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  ButtonBase,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Select,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import CloseIcon from '@mui/icons-material/Close';
import PlaceIcon from '@mui/icons-material/Place';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SpeedIcon from '@mui/icons-material/Speed';
import NavigationIcon from '@mui/icons-material/Navigation';
import RouteIcon from '@mui/icons-material/Route';
import BatteryIcon from '@mui/icons-material/Battery5Bar';
import ShareIcon from '@mui/icons-material/Share';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import TerminalIcon from '@mui/icons-material/Terminal';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import StreetviewIcon from '@mui/icons-material/Streetview';
import RefreshIcon from '@mui/icons-material/Refresh';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import PowerIcon from '@mui/icons-material/Power';
import SmsIcon from '@mui/icons-material/Sms';
import EditIcon from '@mui/icons-material/Edit';
import AssessmentIcon from '@mui/icons-material/Assessment';
import NearMeIcon from '@mui/icons-material/NearMe';
import KeyIcon from '@mui/icons-material/VpnKey';
import SatelliteIcon from '@mui/icons-material/SatelliteAlt';
import VideocamIcon from '@mui/icons-material/Videocam';
import AddressValue from '../common/components/AddressValue';
import EngineControlDialog from '../common/components/xmart/EngineControlDialog';
import TrackerSmsDialog from '../common/components/xmart/TrackerSmsDialog';
import { useDeviceReadonly, useRestriction } from '../common/util/permissions';
import { useAttributePreference } from '../common/util/preferences';
import { useCatch } from '../reactHelper';
import { videoChannels } from '../common/components/xmart/trackerSetup';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { devicesActions } from '../store';
import { iconState, liveStatus, statusColor, statusLabel, stopSince } from './liveState';
import { VEHICLE_TYPES, vehicleIconUrl, vehicleTypeOf } from './vehicleTypes';
import { ago, kmh, pktDateTime, span } from './format';

export const PANEL_HEIGHT = 318;

const useStyles = makeStyles()((theme) => ({
  root: {
    height: PANEL_HEIGHT,
    minHeight: PANEL_HEIGHT,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: theme.palette.background.paper,
    borderTop: `1px solid ${theme.palette.divider}`,
    boxShadow: '0 -6px 20px rgba(15,23,42,0.06)',
  },
  head: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(0.75, 1.5),
    borderBottom: `1px solid ${theme.palette.divider}`,
  },
  name: { fontWeight: 800, fontSize: '0.98rem' },
  pill: { fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: 6 },
  body: {
    flex: 1,
    minHeight: 0,
    display: 'grid',
    gridTemplateColumns: '92px minmax(0, 1fr) 260px',
    gap: theme.spacing(1.5),
    overflow: 'hidden',
    padding: theme.spacing(1, 1.5),
  },
  iconBox: {
    borderRadius: 12,
    border: `1px solid ${theme.palette.divider}`,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  middle: { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 },
  address: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '6px 10px',
    borderRadius: 10,
    backgroundColor: theme.palette.background.default,
    fontSize: '0.8rem',
    minWidth: 0,
    '& .text': {
      flex: 1,
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  },
  tiles: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 },
  tile: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 10px',
    borderRadius: 10,
    border: `1px solid ${theme.palette.divider}`,
    '& svg': { color: theme.palette.primary.main, fontSize: 20 },
  },
  tileValue: { fontSize: '0.92rem', fontWeight: 800, lineHeight: 1.1 },
  tileLabel: { fontSize: '0.66rem', color: theme.palette.text.secondary },
  info: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    columnGap: 24,
    rowGap: 2,
  },
  infoRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 8,
    fontSize: '0.76rem',
    padding: '2px 0',
    borderBottom: `1px dashed ${theme.palette.divider}`,
    '& span:first-of-type': { color: theme.palette.text.secondary, whiteSpace: 'nowrap' },
    '& span:last-of-type': {
      fontWeight: 700,
      textAlign: 'right',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
  },
  street: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: '#0f172a',
    display: 'flex',
    flexDirection: 'column',
  },
  streetLabel: {
    position: 'absolute',
    top: 6,
    left: 8,
    zIndex: 1,
    fontSize: '0.7rem',
    fontWeight: 700,
    color: '#fff',
    textShadow: '0 1px 2px rgba(0,0,0,0.6)',
    display: 'flex',
    alignItems: 'center',
    gap: 4,
  },
  streetEmpty: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    color: '#e2e8f0',
    fontSize: '0.78rem',
    textDecoration: 'none',
  },
  actions: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    borderTop: `1px solid ${theme.palette.divider}`,
  },
  action: {
    padding: theme.spacing(0.9),
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    fontSize: '0.74rem',
    fontWeight: 600,
    '& svg': { fontSize: 19, color: theme.palette.primary.main },
    '&:hover': { backgroundColor: theme.palette.action.hover },
    '&.Mui-disabled': { opacity: 0.45 },
  },
}));

const toRad = (d) => (Number(d) * Math.PI) / 180;
const metersBetween = (lat1, lon1, lat2, lon2) => {
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(a));
};
const bearing = (lat1, lon1, lat2, lon2) => {
  const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
  return Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
};

// Street View: a picture of the place where the vehicle was when it was chosen (fast, it does not
// reload on every new position); the refresh button takes the current place, a click opens Google.
const StreetViewBox = ({ deviceId, position, googleKey, classes }) => {
  const [spot, setSpot] = useState(null);
  const [state, setState] = useState('checking');
  const [imageFailed, setImageFailed] = useState(false);
  const [pano, setPano] = useState(null);
  const hasPosition = Boolean(position);

  const take = () =>
    position &&
    setSpot({
      lat: position.latitude.toFixed(6),
      lon: position.longitude.toFixed(6),
      heading: Math.round(position.course || 0),
    });

  useEffect(() => {
    setSpot(null);
  }, [deviceId]);
  useEffect(() => {
    if (!spot && hasPosition) take();
  }, [spot, hasPosition]);

  // nothing found near the old spot: look again once the vehicle has moved about 500 m
  useEffect(() => {
    if (state !== 'none' || !spot || !position) return;
    if (metersBetween(spot.lat, spot.lon, position.latitude, position.longitude) > 500) take();
  }, [state, spot, position]);

  useEffect(() => {
    if (!spot || !googleKey) return undefined;
    let active = true;
    setState('checking');
    setImageFailed(false);
    setPano(null);
    const ask = (radius) =>
      fetch(
        `https://maps.googleapis.com/maps/api/streetview/metadata?location=${spot.lat},${spot.lon}&radius=${radius}&source=outdoor&key=${googleKey}`,
      ).then((r) => r.json());
    // first the street the vehicle is on, then the nearest Street View within 2.5 km
    ask(80)
      .then((meta) => (meta.status === 'ZERO_RESULTS' ? ask(2500) : meta))
      .then((meta) => {
        if (!active) return;
        if (meta.status === 'OK') {
          const lat = meta.location?.lat;
          const lng = meta.location?.lng;
          const away = lat != null ? metersBetween(spot.lat, spot.lon, lat, lng) : 0;
          setPano({ id: meta.pano_id, lat, lng, away });
          setState('ok');
        } else if (meta.status === 'ZERO_RESULTS' || meta.status === 'NOT_FOUND') setState('none');
        else setState('embed');
      })
      .catch(() => active && setState('embed'));
    return () => {
      active = false;
    };
  }, [spot, googleKey]);

  const url = spot
    ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${spot.lat}%2C${spot.lon}&heading=${spot.heading}`
    : null;

  let content;
  if (!spot) {
    content = (
      <div className={classes.streetEmpty}>
        <StreetviewIcon sx={{ fontSize: 34 }} />
        No location yet
      </div>
    );
  } else if (googleKey && state === 'ok' && !imageFailed) {
    const near = pano && pano.away > 120;
    // outdoor only: indoor photos (shops, offices) are left out
    const where = pano?.id
      ? `pano=${pano.id}`
      : `location=${spot.lat},${spot.lon}&radius=80&source=outdoor`;
    // a nearby Street View looks towards the vehicle; on its own street it looks the way it drives
    const heading = near ? bearing(pano.lat, pano.lng, spot.lat, spot.lon) : spot.heading;
    const link = near
      ? `https://www.google.com/maps/@?api=1&map_action=pano&pano=${pano.id}&heading=${heading}`
      : url;
    content = (
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        style={{ flex: 1, display: 'flex', position: 'relative' }}
      >
        <img
          alt="Street View"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          src={`https://maps.googleapis.com/maps/api/streetview?size=520x300&${where}&heading=${heading}&fov=90&key=${googleKey}`}
          onError={() => setImageFailed(true)}
        />
        {near && (
          <span
            style={{
              position: 'absolute',
              left: 6,
              bottom: 6,
              padding: '2px 8px',
              borderRadius: 10,
              fontSize: 11,
              color: '#fff',
              background: 'rgba(15,23,42,0.65)',
            }}
          >
            Nearest Street View ·{' '}
            {pano.away >= 1000
              ? `${(pano.away / 1000).toFixed(1)} km`
              : `${Math.round(pano.away)} m`}{' '}
            away
          </span>
        )}
      </a>
    );
  } else if (googleKey && (state === 'embed' || imageFailed)) {
    content = (
      <iframe
        title="Street View"
        style={{ border: 0, flex: 1, width: '100%' }}
        src={`https://www.google.com/maps/embed/v1/streetview?key=${googleKey}&location=${spot.lat},${spot.lon}&heading=${spot.heading}&fov=90`}
      />
    );
  } else {
    content = (
      <a className={classes.streetEmpty} href={url} target="_blank" rel="noreferrer">
        <StreetviewIcon sx={{ fontSize: 34 }} />
        {googleKey && state === 'checking' && 'Loading Street View…'}
        {googleKey && state === 'none' && 'No Street View within 2.5 km — open Google Maps'}
        {!googleKey && 'Open Street View'}
      </a>
    );
  }

  return (
    <div className={classes.street}>
      <div className={classes.streetLabel}>
        <StreetviewIcon sx={{ fontSize: 15 }} />
        Street View
      </div>
      {spot && (
        <Tooltip title="Show the vehicle's place now">
          <IconButton
            size="small"
            onClick={take}
            sx={{
              position: 'absolute',
              top: 2,
              right: 4,
              zIndex: 1,
              color: '#fff',
              bgcolor: 'rgba(15,23,42,0.45)',
              '&:hover': { bgcolor: 'rgba(15,23,42,0.7)' },
            }}
          >
            <RefreshIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
      {content}
    </div>
  );
};

const compass = (course) => {
  if (course == null) return '-';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((course % 360) + 360) % 360) / 45) % 8];
};

const battery = (a) => {
  if (a.batteryLevel != null) return `${Math.round(a.batteryLevel)}%`;
  if (a.battery != null) return `${Number(a.battery).toFixed(1)} V`;
  if (a.power != null) return `${Number(a.power).toFixed(1)} V`;
  return '-';
};

const DetailsPanel = ({ deviceId, position, today, onClose, onVideo }) => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const device = useSelector((state) => state.devices.items[deviceId]);
  const user = useSelector((state) => state.session.user);
  const deviceReadonly = useDeviceReadonly();
  const readonly = useRestriction('readonly');
  const limitCommands = useRestriction('limitCommands');
  const disableReports = useRestriction('disableReports');
  const googleKey = useAttributePreference('googleKey');
  const [commandAnchor, setCommandAnchor] = useState(null);
  const [moreAnchor, setMoreAnchor] = useState(null);
  const [engine, setEngine] = useState(null);
  const [smsOpen, setSmsOpen] = useState(false);

  const saveType = useCatch(async (category) => {
    const current = await fetchOrThrow(`api/devices/${deviceId}`).then((r) => r.json());
    const response = await fetchOrThrow(`api/devices/${deviceId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...current, category }),
    });
    dispatch(devicesActions.update([await response.json()]));
  });

  if (!device) return null;
  const status = liveStatus(device, position);
  const color = statusColor[status];
  const a = position?.attributes || {};
  const moving = status === 'moving';
  const since = moving ? null : stopSince(device, position);
  const odometer = a.odometer != null ? a.odometer : a.totalDistance;
  const type = vehicleTypeOf(device);
  const lat = position?.latitude;
  const lon = position?.longitude;
  const streetUrl = position
    ? `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat}%2C${lon}&heading=${position.course || 0}`
    : null;

  return (
    <div className={classes.root}>
      <div className={classes.head}>
        <Typography className={classes.name}>{device.name}</Typography>
        <span className={classes.pill} style={{ color, backgroundColor: `${color}1A` }}>
          {statusLabel[status]}
        </span>
        <Typography variant="caption" color="textSecondary" sx={{ ml: 1 }}>
          {`IMEI ${device.uniqueId}${device.phone ? ` • SIM ${device.phone}` : ''}`}
        </Typography>
        <div style={{ flex: 1 }} />
        <Typography variant="caption" color="textSecondary">
          Vehicle type
        </Typography>
        <Select
          size="small"
          value={type}
          disabled={deviceReadonly}
          onChange={(e) => saveType(e.target.value)}
          sx={{
            minWidth: 150,
            fontSize: '0.8rem',
            '& .MuiSelect-select': { py: 0.5, display: 'flex', alignItems: 'center', gap: 1 },
          }}
        >
          {VEHICLE_TYPES.map((it) => (
            <MenuItem key={it.key} value={it.key} sx={{ gap: 1, fontSize: '0.85rem' }}>
              <img
                src={vehicleIconUrl(it.key, iconState(status), 22)}
                width={22}
                height={22}
                alt=""
              />
              {it.label}
            </MenuItem>
          ))}
        </Select>
        <IconButton size="small" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </div>
      <div className={classes.body}>
        <div
          className={classes.iconBox}
          style={{ backgroundColor: `${color}12`, borderColor: `${color}55` }}
        >
          <img src={vehicleIconUrl(type, iconState(status), 56)} width={56} height={56} alt="" />
          <Typography variant="caption" fontWeight={700} style={{ color }}>
            {moving ? `${kmh(position?.speed)} km/h` : statusLabel[status]}
          </Typography>
        </div>
        <div className={classes.middle}>
          <div className={classes.address}>
            <PlaceIcon fontSize="small" color="error" />
            <span className="text">
              {position ? (
                <AddressValue
                  latitude={lat}
                  longitude={lon}
                  originalAddress={position.address}
                  auto
                />
              ) : (
                'No location yet: the tracker has not sent a GPS position'
              )}
            </span>
            {position && (
              <>
                <Tooltip title="Copy coordinates">
                  <IconButton
                    size="small"
                    onClick={() =>
                      navigator.clipboard?.writeText(`${lat.toFixed(6)}, ${lon.toFixed(6)}`)
                    }
                  >
                    <ContentCopyIcon sx={{ fontSize: 15 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Open in Google Maps">
                  <IconButton
                    size="small"
                    component="a"
                    target="_blank"
                    href={`https://www.google.com/maps/search/?api=1&query=${lat}%2C${lon}`}
                  >
                    <OpenInNewIcon sx={{ fontSize: 15 }} />
                  </IconButton>
                </Tooltip>
              </>
            )}
          </div>
          <div className={classes.tiles}>
            <div className={classes.tile}>
              <SpeedIcon />
              <div>
                <div
                  className={classes.tileValue}
                >{`${moving ? kmh(position?.speed) : 0} km/h`}</div>
                <div className={classes.tileLabel}>Speed</div>
              </div>
            </div>
            <div className={classes.tile}>
              <NavigationIcon style={{ transform: `rotate(${position?.course || 0}deg)` }} />
              <div>
                <div className={classes.tileValue}>{compass(position?.course)}</div>
                <div className={classes.tileLabel}>Direction</div>
              </div>
            </div>
            <div className={classes.tile}>
              <RouteIcon />
              <div>
                <div className={classes.tileValue}>
                  {today ? `${(today.distance / 1000).toFixed(1)} km` : '-'}
                </div>
                <div className={classes.tileLabel}>Today km</div>
              </div>
            </div>
            <div className={classes.tile}>
              <BatteryIcon />
              <div>
                <div className={classes.tileValue}>{battery(a)}</div>
                <div className={classes.tileLabel}>Battery / Power</div>
              </div>
            </div>
          </div>
          <div className={classes.info}>
            <div className={classes.infoRow}>
              <span>Last update</span>
              <span>{ago(position?.fixTime || device.lastUpdate)}</span>
            </div>
            <div className={classes.infoRow}>
              <span>Odometer</span>
              <span>{odometer != null ? `${(odometer / 1000).toFixed(1)} km` : '-'}</span>
            </div>
            <div className={classes.infoRow}>
              <span>Time</span>
              <span>{pktDateTime(position?.fixTime)}</span>
            </div>
            <div className={classes.infoRow}>
              <span>Stop duration</span>
              <span>{since ? span(Date.now() - new Date(since).getTime()) : '0s'}</span>
            </div>
            <div className={classes.infoRow}>
              <span>
                <KeyIcon sx={{ fontSize: 12, mr: 0.5, verticalAlign: 'middle' }} />
                ACC
              </span>
              <span style={{ color: a.ignition ? '#16A34A' : undefined }}>
                {a.ignition == null ? '-' : a.ignition ? 'ON' : 'OFF'}
              </span>
            </div>
            <div className={classes.infoRow}>
              <span>
                <SatelliteIcon sx={{ fontSize: 12, mr: 0.5, verticalAlign: 'middle' }} />
                GPS
              </span>
              <span>
                {position
                  ? `${position.valid === false ? 'No fix' : 'Fixed'}${a.sat != null ? ` • ${a.sat} sat` : ''}`
                  : '-'}
              </span>
            </div>
            <div className={classes.infoRow}>
              <span>Today max speed</span>
              <span>{today?.maxSpeed != null ? `${kmh(today.maxSpeed)} km/h` : '-'}</span>
            </div>
            <div className={classes.infoRow}>
              <span>Engine cut</span>
              <span style={{ color: a.blocked ? '#DC2626' : undefined }}>
                {a.blocked == null ? '-' : a.blocked ? 'Cut' : 'Normal'}
              </span>
            </div>
          </div>
        </div>
        <StreetViewBox
          deviceId={deviceId}
          position={position}
          googleKey={googleKey}
          classes={classes}
        />
      </div>
      <div
        className={classes.actions}
        style={
          onVideo && videoChannels(device) > 0
            ? { gridTemplateColumns: 'repeat(5, 1fr)' }
            : undefined
        }
      >
        {onVideo && videoChannels(device) > 0 && (
          <ButtonBase className={classes.action} onClick={onVideo}>
            <VideocamIcon />
            Video
          </ButtonBase>
        )}
        <ButtonBase
          className={classes.action}
          disabled={readonly || user.temporary}
          onClick={() => navigate(`/settings/device/${deviceId}/share`)}
        >
          <ShareIcon />
          Share
        </ButtonBase>
        <ButtonBase
          className={classes.action}
          onClick={() => navigate(`/replay?deviceId=${deviceId}`)}
        >
          <PlayArrowIcon />
          Playback
        </ButtonBase>
        <ButtonBase
          className={classes.action}
          disabled={readonly || limitCommands}
          onClick={(e) => setCommandAnchor(e.currentTarget)}
        >
          <TerminalIcon />
          Command
        </ButtonBase>
        <ButtonBase className={classes.action} onClick={(e) => setMoreAnchor(e.currentTarget)}>
          <MoreHorizIcon />
          More
        </ButtonBase>
      </div>

      <Menu
        anchorEl={commandAnchor}
        open={Boolean(commandAnchor)}
        onClose={() => setCommandAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <MenuItem disabled>
          <Typography variant="caption">{`Send command — ${device.name}`}</Typography>
        </MenuItem>
        <MenuItem
          onClick={() => {
            setCommandAnchor(null);
            setEngine('engineStop');
          }}
        >
          <ListItemIcon>
            <PowerSettingsNewIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText slotProps={{ primary: { color: 'error', fontWeight: 700 } }}>
            Engine cut (kill engine)
          </ListItemText>
        </MenuItem>
        <MenuItem
          onClick={() => {
            setCommandAnchor(null);
            setEngine('engineResume');
          }}
        >
          <ListItemIcon>
            <PowerIcon fontSize="small" color="success" />
          </ListItemIcon>
          <ListItemText slotProps={{ primary: { color: 'success.main', fontWeight: 700 } }}>
            Engine restore
          </ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => {
            setCommandAnchor(null);
            setSmsOpen(true);
          }}
        >
          <ListItemIcon>
            <SmsIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Tracker SMS</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => navigate(`/settings/device/${deviceId}/command`)}>
          <ListItemIcon>
            <TerminalIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>All commands</ListItemText>
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={moreAnchor}
        open={Boolean(moreAnchor)}
        onClose={() => setMoreAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <MenuItem onClick={() => navigate(`/tracking/${deviceId}`)}>
          <ListItemIcon>
            <NearMeIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Live tracking page</ListItemText>
        </MenuItem>
        {!disableReports && (
          <MenuItem onClick={() => navigate(`/reports/combined?deviceId=${deviceId}`)}>
            <ListItemIcon>
              <AssessmentIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Report</ListItemText>
          </MenuItem>
        )}
        {!deviceReadonly && (
          <MenuItem onClick={() => navigate(`/settings/device/${deviceId}`)}>
            <ListItemIcon>
              <EditIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Edit vehicle</ListItemText>
          </MenuItem>
        )}
        {streetUrl && (
          <MenuItem
            component="a"
            target="_blank"
            href={streetUrl}
            onClick={() => setMoreAnchor(null)}
          >
            <ListItemIcon>
              <StreetviewIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>Street View (full screen)</ListItemText>
          </MenuItem>
        )}
      </Menu>
      <EngineControlDialog
        deviceId={engine ? deviceId : null}
        action={engine}
        onClose={() => setEngine(null)}
      />
      <TrackerSmsDialog deviceId={smsOpen ? deviceId : null} onClose={() => setSmsOpen(false)} />
    </div>
  );
};

export default DetailsPanel;
