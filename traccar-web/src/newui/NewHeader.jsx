import { createElement, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Box, ButtonBase, IconButton, Tooltip, Typography } from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import WbSunnyIcon from '@mui/icons-material/WbSunnyOutlined';
import CloudIcon from '@mui/icons-material/CloudOutlined';
import ThunderstormIcon from '@mui/icons-material/ThunderstormOutlined';
import WaterDropIcon from '@mui/icons-material/WaterDropOutlined';
import PlaceIcon from '@mui/icons-material/Place';
import RouteIcon from '@mui/icons-material/Route';
import NotificationsIcon from '@mui/icons-material/NotificationsNone';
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
    borderRadius: 999,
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
    height: 28,
    flexShrink: 0,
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

// "Today / n km": km driven today by the vehicles (own, or the chosen customer's), Pakistan time
const TodayKm = ({ navigate }) => {
  const devices = useSelector((state) => state.devices.items);
  const customer = useSelector((state) => state.devices.customer);
  const ids = useMemo(() => {
    const only = customer ? new Set(customer.deviceIds) : null;
    return Object.values(devices)
      .filter((d) => !only || only.has(d.id))
      .map((d) => d.id);
  }, [devices, customer]);
  const today = useTodayKm(ids);
  const km = useMemo(
    () => Object.values(today).reduce((sum, row) => sum + (row?.distance || 0), 0) / 1000,
    [today],
  );
  const loaded = Object.keys(today).length > 0;
  return (
    <Tooltip title="Distance driven today by all vehicles (Pakistan time)">
      <ButtonBase
        onClick={() => navigate('/reports/summary')}
        sx={{ display: 'flex', alignItems: 'center', gap: 1.2, px: 0.5, borderRadius: 2 }}
      >
        <RouteIcon sx={{ color: 'primary.main' }} />
        <Box sx={{ textAlign: 'left', lineHeight: 1.15 }}>
          <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary', lineHeight: 1.2 }}>
            Today
          </Typography>
          <Typography sx={{ fontSize: '0.92rem', fontWeight: 800, lineHeight: 1.2 }}>
            {loaded
              ? `${km.toLocaleString('en-US', { maximumFractionDigits: km < 100 ? 1 : 0 })} km`
              : '0 km'}
          </Typography>
        </Box>
      </ButtonBase>
    </Tooltip>
  );
};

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
      import('./HomeDashboardPage');
      import('./ObjectsPage');
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <header className={classes.root}>
      <Box
        sx={{
          flex: '1 1 340px',
          minWidth: 200,
          maxWidth: 520,
          '& .MuiOutlinedInput-root': { borderRadius: 999, backgroundColor: 'background.default' },
        }}
      >
        <UnifiedSearch manager={manager} />
      </Box>
      <div className={classes.spacer} />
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
      <div className={classes.divider} />
      <TodayKm navigate={navigate} />
      {!readonly && (
        <>
          <div className={classes.divider} />
          <Tooltip title="Alerts">
            <IconButton onClick={() => navigate('/alarm-console')}>
              <Badge color="error" badgeContent={eventCount} max={99}>
                <NotificationsIcon />
              </Badge>
            </IconButton>
          </Tooltip>
        </>
      )}
      <div className={classes.divider} />
      <Box sx={{ flexShrink: 0, '& .MuiInputBase-root': { minWidth: '128px !important' } }}>
        <LanguageSelector globe />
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
        <UserMenu onClassic={() => setUi('classic')} />
      </Box>
    </header>
  );
};

export default NewHeader;
