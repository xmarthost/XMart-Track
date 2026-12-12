import { createElement, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Box, Button, IconButton, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import WbSunnyIcon from '@mui/icons-material/WbSunnyOutlined';
import CloudIcon from '@mui/icons-material/CloudOutlined';
import ThunderstormIcon from '@mui/icons-material/ThunderstormOutlined';
import WaterDropIcon from '@mui/icons-material/WaterDropOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import ScheduleIcon from '@mui/icons-material/Schedule';
import NearMeIcon from '@mui/icons-material/NearMe';
import NotificationsIcon from '@mui/icons-material/NotificationsNone';
import ViewQuiltIcon from '@mui/icons-material/ViewQuiltOutlined';
import {
  CustomerSelector,
  DeviceSearch,
  LanguageSelector,
  UserMenu,
} from '../common/components/xmart/AppHeader';
import { useManager, useRestriction } from '../common/util/permissions';
import { pkt } from './format';
import { useUiMode } from './uiMode';

export const NEW_HEADER_HEIGHT = 64;

const useStyles = makeStyles()((theme) => ({
  root: {
    height: NEW_HEADER_HEIGHT,
    minHeight: NEW_HEADER_HEIGHT,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    padding: theme.spacing(0, 2),
    backgroundColor: theme.palette.background.paper,
    borderBottom: `1px solid ${theme.palette.divider}`,
    zIndex: 10,
    '@media print': { display: 'none' },
  },
  pill: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    padding: theme.spacing(0.75, 1.5),
    borderRadius: 12,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.default,
    whiteSpace: 'nowrap',
    flexShrink: 0,
  },
  part: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    '& .MuiTypography-root': { fontSize: '0.82rem', fontWeight: 600 },
  },
  sub: {
    fontSize: '0.68rem !important',
    fontWeight: '500 !important',
    color: theme.palette.text.secondary,
    lineHeight: 1.1,
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: theme.palette.divider,
  },
  spacer: { flex: 1 },
  devicesButton: {
    textTransform: 'none',
    fontWeight: 700,
    borderRadius: 10,
    whiteSpace: 'nowrap',
  },
  classic: {
    textTransform: 'none',
    fontWeight: 600,
    borderRadius: 10,
    whiteSpace: 'nowrap',
  },
}));

const weatherIcon = (code) => {
  if (code == null) return WbSunnyIcon;
  if (code >= 95) return ThunderstormIcon;
  if (code >= 51) return WaterDropIcon;
  if (code >= 2) return CloudIcon;
  return WbSunnyIcon;
};

// temperature and place of the fleet (selected vehicle, else the first one), refreshed every 30 min
const useWeather = () => {
  const selectedId = useSelector((state) => state.devices.selectedId);
  const anchor = useSelector((state) => {
    const positions = state.session.positions;
    return positions[selectedId] || Object.values(positions)[0] || null;
  });
  const lat = anchor ? anchor.latitude.toFixed(1) : null;
  const lon = anchor ? anchor.longitude.toFixed(1) : null;
  const [weather, setWeather] = useState(null);

  useEffect(() => {
    if (!lat || !lon) return undefined;
    let active = true;
    const load = async () => {
      try {
        const query = `latitude=${lat}&longitude=${lon}&current=temperature_2m,surface_pressure,weather_code`;
        const [meteo, place] = await Promise.all([
          fetch(`https://api.open-meteo.com/v1/forecast?${query}`).then((r) =>
            r.ok ? r.json() : null,
          ),
          fetch(`api/server/geocode?latitude=${lat}&longitude=${lon}`).then((r) =>
            r.ok ? r.text() : null,
          ),
        ]);
        if (!active) return;
        const parts = (place || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        setWeather({
          temperature: meteo?.current?.temperature_2m,
          pressure: meteo?.current?.surface_pressure,
          code: meteo?.current?.weather_code,
          place: parts.length > 2 ? parts[parts.length - 3] : parts[0],
        });
      } catch {
        // no weather (offline or blocked): the header shows the clock only
      }
    };
    load();
    const timer = setInterval(load, 30 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [lat, lon]);

  return weather;
};

const Clock = () => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30 * 1000);
    return () => clearInterval(timer);
  }, []);
  const date = pkt(now, { month: 'short', day: 'numeric', year: 'numeric' });
  const time = pkt(now, { hour: 'numeric', minute: '2-digit', hour12: true });
  return <Typography>{`${date} • ${time.toUpperCase()}`}</Typography>;
};

const WeatherGlyph = ({ code }) => {
  return createElement(weatherIcon(code), { fontSize: 'small', sx: { color: '#F59E0B' } });
};

const NewHeader = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const manager = useManager();
  const readonly = useRestriction('readonly');
  const weather = useWeather();
  const [, setUi] = useUiMode();
  const eventCount = useSelector((state) => state.events.items.length);
  const deviceCount = useSelector((state) => Object.keys(state.devices.items).length);

  return (
    <header className={classes.root}>
      <div className={classes.pill}>
        {weather?.temperature != null && (
          <div className={classes.part}>
            <WeatherGlyph code={weather.code} />
            <Typography>{`${Math.round(weather.temperature)}°C`}</Typography>
          </div>
        )}
        {weather?.place && (
          <div className={classes.part} style={{ maxWidth: 170 }}>
            <PlaceIcon fontSize="small" color="error" />
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap>{weather.place}</Typography>
              {weather.pressure != null && (
                <Typography
                  className={classes.sub}
                >{`Pressure ${Math.round(weather.pressure)} hPa`}</Typography>
              )}
            </Box>
          </div>
        )}
        {weather && <span className={classes.divider} />}
        <div className={classes.part}>
          <ScheduleIcon fontSize="small" color="primary" />
          <Clock />
        </div>
      </div>
      {manager && <CustomerSelector />}
      {!readonly && (
        <Button
          variant="outlined"
          className={classes.devicesButton}
          startIcon={<NearMeIcon />}
          onClick={() => navigate('/objects')}
        >
          {`All Devices (${deviceCount})`}
        </Button>
      )}
      <div className={classes.spacer} />
      <Box sx={{ flex: '0 1 300px', minWidth: 150, '& > *': { width: '100% !important' } }}>
        <DeviceSearch />
      </Box>
      <Tooltip title="Go back to the classic XMart design">
        <Button
          variant="text"
          color="inherit"
          className={classes.classic}
          startIcon={<ViewQuiltIcon />}
          onClick={() => setUi('classic')}
        >
          Classic view
        </Button>
      </Tooltip>
      {!readonly && (
        <IconButton onClick={() => navigate('/alarm-console')}>
          <Badge color="error" badgeContent={eventCount} max={99}>
            <NotificationsIcon />
          </Badge>
        </IconButton>
      )}
      <LanguageSelector />
      <UserMenu />
    </header>
  );
};

export default NewHeader;
