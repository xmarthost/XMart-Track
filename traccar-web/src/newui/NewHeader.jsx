import { createElement, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Box, Button, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import WbSunnyIcon from '@mui/icons-material/WbSunnyOutlined';
import CloudIcon from '@mui/icons-material/CloudOutlined';
import ThunderstormIcon from '@mui/icons-material/ThunderstormOutlined';
import WaterDropIcon from '@mui/icons-material/WaterDropOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import RouteIcon from '@mui/icons-material/Route';
import SpeedIcon from '@mui/icons-material/Speed';
import EventBusyIcon from '@mui/icons-material/EventBusyOutlined';
import NotificationsIcon from '@mui/icons-material/NotificationsNone';
import ViewQuiltIcon from '@mui/icons-material/ViewQuiltOutlined';
import { LanguageSelector, UserMenu } from '../common/components/xmart/AppHeader';
import UnifiedSearch from './UnifiedSearch';
import useTodayKm from './useTodayKm';
import { useManager, useRestriction } from '../common/util/permissions';
import useLiveFeed from './useLiveFeed';
import { useUiMode } from './uiMode';

export const NEW_HEADER_HEIGHT = 64;

const useStyles = makeStyles()((theme) => ({
  root: {
    height: NEW_HEADER_HEIGHT,
    minHeight: NEW_HEADER_HEIGHT,
    minWidth: 0,
    overflow: 'hidden',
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

const WeatherGlyph = ({ code }) => {
  return createElement(weatherIcon(code), { fontSize: 'small', sx: { color: '#F59E0B' } });
};

// next to the search: what the status box on the map does not show. Km driven today by the vehicles
// (own, or the chosen customer's), the top speed today, and vehicles whose subscription ends soon.
const DAY = 24 * 3600 * 1000;
const HeaderStats = ({ navigate }) => {
  const devices = useSelector((state) => state.devices.items);
  const customer = useSelector((state) => state.devices.customer);
  const scoped = useMemo(() => {
    const ids = customer ? new Set(customer.deviceIds) : null;
    return Object.values(devices).filter((d) => !ids || ids.has(d.id));
  }, [devices, customer]);
  const today = useTodayKm(useMemo(() => scoped.map((d) => d.id), [scoped]));
  const { km, top, topName } = useMemo(() => {
    let meters = 0;
    let best = 0;
    let name = '';
    scoped.forEach((d) => {
      const row = today[d.id];
      if (!row) return;
      meters += row.distance || 0;
      if ((row.maxSpeed || 0) > best) {
        best = row.maxSpeed;
        name = d.name;
      }
    });
    return { km: meters / 1000, top: Math.round(best * 1.852), topName: name };
  }, [scoped, today]);
  const expiring = useMemo(() => {
    const now = Date.now();
    return scoped.filter((d) => {
      const t = d.expirationTime ? new Date(d.expirationTime).getTime() : null;
      return t && t > now && t < now + 30 * DAY;
    }).length;
  }, [scoped]);
  const loaded = Object.keys(today).length > 0;
  return (
    <Box sx={{ display: 'flex', gap: 0.75, flexShrink: 0 }}>
      <Tooltip title="Distance driven today by all vehicles (Pakistan time) — open the fleet dashboard">
        <ButtonBase onClick={() => navigate('/fleet')} sx={pillSx('#0F766E')}>
          <RouteIcon sx={{ fontSize: 16 }} />
          <span style={{ fontWeight: 600 }}>Today</span>
          {loaded
            ? `${km.toLocaleString('en-US', { maximumFractionDigits: km < 100 ? 1 : 0 })} km`
            : '…'}
        </ButtonBase>
      </Tooltip>
      {loaded && top > 0 && (
        <Tooltip title={`Highest speed today: ${topName}`}>
          <ButtonBase
            onClick={() => navigate('/fleet')}
            sx={pillSx(top > 100 ? '#DC2626' : '#2563EB')}
          >
            <SpeedIcon sx={{ fontSize: 16 }} />
            <span style={{ fontWeight: 600 }}>Top</span>
            {`${top} km/h`}
          </ButtonBase>
        </Tooltip>
      )}
      {expiring > 0 && (
        <Tooltip title="Vehicles whose subscription ends in the next 30 days — open the list">
          <ButtonBase
            onClick={() => navigate('/objects', { state: { status: 'all', sort: 'expiry' } })}
            sx={pillSx('#D97706')}
          >
            <EventBusyIcon sx={{ fontSize: 16 }} />
            <span style={{ fontWeight: 600 }}>Expiring</span>
            {expiring}
          </ButtonBase>
        </Tooltip>
      )}
    </Box>
  );
};

const pillSx = (color) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 0.6,
  px: 1.1,
  py: 0.6,
  borderRadius: 2.5,
  fontSize: '0.8rem',
  fontWeight: 800,
  color,
  border: '1px solid',
  borderColor: `${color}33`,
  backgroundColor: `${color}0F`,
  whiteSpace: 'nowrap',
});

const NewHeader = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const manager = useManager();
  const readonly = useRestriction('readonly');
  const weather = useWeather();
  const [, setUi] = useUiMode();
  const eventCount = useSelector((state) => state.events.items.length);

  useLiveFeed();

  // the other pages of the new design are fetched while the user looks at the first one
  useEffect(() => {
    const timer = setTimeout(() => {
      import('./PlaybackPage');
      import('./AlarmConsolePage');
      import('./FleetDashboardPage');
      import('./ObjectsPage');
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <header className={classes.root}>
      {weather?.temperature != null && (
        <Tooltip
          title={weather.pressure != null ? `Pressure ${Math.round(weather.pressure)} hPa` : ''}
        >
          <div className={classes.pill}>
            <div className={classes.part}>
              <WeatherGlyph code={weather.code} />
              <Typography>{`${Math.round(weather.temperature)}°C`}</Typography>
            </div>
            {weather.place && (
              <div className={classes.part} style={{ maxWidth: 130 }}>
                <PlaceIcon fontSize="small" color="error" />
                <Typography noWrap>{weather.place}</Typography>
              </div>
            )}
          </div>
        </Tooltip>
      )}
      <Box sx={{ flex: '1 1 300px', minWidth: 200, maxWidth: 480 }}>
        <UnifiedSearch manager={manager} />
      </Box>
      <HeaderStats navigate={navigate} />
      <div className={classes.spacer} />
      <Tooltip title="Go back to the classic XMart design">
        <Button
          variant="text"
          color="inherit"
          className={classes.classic}
          startIcon={<ViewQuiltIcon />}
          onClick={() => setUi('classic')}
        >
          Classic
        </Button>
      </Tooltip>
      {!readonly && (
        <IconButton onClick={() => navigate('/alarm-console')}>
          <Badge color="error" badgeContent={eventCount} max={99}>
            <NotificationsIcon />
          </Badge>
        </IconButton>
      )}
      <Box sx={{ flexShrink: 0, '& .MuiInputBase-root': { minWidth: '112px !important' } }}>
        <LanguageSelector />
      </Box>
      <Box
        sx={{
          flexShrink: 0,
          '& .MuiTypography-root': {
            maxWidth: 120,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          },
        }}
      >
        <UserMenu />
      </Box>
    </header>
  );
};

export default NewHeader;
