import { useEffect, useMemo, useState } from 'react';
import ViewQuiltIcon from '@mui/icons-material/ViewQuiltOutlined';
import LanguageIcon from '@mui/icons-material/Language';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Autocomplete,
  Avatar,
  Box,
  Button,
  Divider,
  InputAdornment,
  ListItemIcon,
  Menu,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import SearchIcon from '@mui/icons-material/Search';
import PersonIcon from '@mui/icons-material/Person';
import TuneIcon from '@mui/icons-material/Tune';
import LogoutIcon from '@mui/icons-material/Logout';
import NotificationsIcon from '@mui/icons-material/Notifications';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import AddBoxIcon from '@mui/icons-material/AddBox';
import IndeterminateCheckBoxIcon from '@mui/icons-material/IndeterminateCheckBox';
import { useLocalization, useTranslation } from '../LocalizationProvider';
import { useAdministrator, useManager, useRestriction } from '../../util/permissions';
import { devicesActions, sessionActions } from '../../../store';
import { useCatch } from '../../../reactHelper';
import fetchOrThrow from '../../util/fetchOrThrow';
import useLogout from '../../util/useLogout';
import xmartIcon from '../../../resources/images/xmart-icon.png';
import { useUiMode } from '../../../newui/uiMode';

export const HEADER_HEIGHT = 56;

const useStyles = makeStyles()((theme) => ({
  root: {
    height: HEADER_HEIGHT,
    minHeight: HEADER_HEIGHT,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    padding: theme.spacing(0, 2),
    backgroundColor: theme.palette.background.paper,
    borderBottom: `1px solid ${theme.palette.divider}`,
    zIndex: 10,
    '@media print': {
      display: 'none',
    },
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    cursor: 'pointer',
    minWidth: 180,
    userSelect: 'none',
  },
  brandIcon: {
    width: 34,
    height: 34,
  },
  brandText: {
    fontWeight: 800,
    fontSize: '1.25rem',
    letterSpacing: '-0.02em',
    color: theme.palette.text.primary,
    '& span': {
      color: theme.palette.primary.main,
    },
  },
  label: {
    whiteSpace: 'nowrap',
    color: theme.palette.text.secondary,
  },
  customer: {
    width: 220,
  },
  search: {
    width: 360,
    flexShrink: 1,
    minWidth: 200,
  },
  spacer: {
    flex: 1,
  },
  user: {
    textTransform: 'none',
    color: theme.palette.text.primary,
  },
  avatar: {
    width: 32,
    height: 32,
    backgroundColor: theme.palette.primary.main,
    fontSize: '0.9rem',
  },
}));

const ALL = -1;
const digitsOf = (value) => String(value || '').replace(/\D/g, '');

// Dealer / admin: whose vehicles Monitor shows — own, every customer's ("All") or one customer's.
// Search by name, username, email or phone; each customer shows online / total vehicles.
export const useCustomerScope = (enabled = true) => {
  const dispatch = useDispatch();
  const customer = useSelector((state) => state.devices.customer);
  const ownDevices = useSelector((state) => state.devices.items);
  const portal = useSelector((state) => state.devices.portal || {});
  const [customers, setCustomers] = useState(null);
  const [fleet, setFleet] = useState(null);

  const loadFleet = async () => {
    const response = await fetchOrThrow('api/xmart/dealer/fleet');
    const result = await response.json();
    setFleet(result);
    return result;
  };

  const load = useCatch(async () => {
    const [summary] = await Promise.all([
      fetchOrThrow('api/xmart/dealer').then((r) => r.json()),
      loadFleet(),
    ]);
    setCustomers(summary.customers || []);
  });

  // the list is ready before it is opened (and read again each time it is opened)
  useEffect(() => {
    if (enabled) load();
  }, [enabled]);

  const onlineOf = (ids) => {
    const byId = Object.fromEntries((fleet?.devices || []).map((d) => [d.id, d]));
    return ids.filter((id) => (byId[id] || ownDevices[id])?.status === 'online').length;
  };

  const selectCustomer = useCatch(async (option) => {
    if (!option) {
      dispatch(devicesActions.setCustomer(null));
      return;
    }
    const data = fleet || (await loadFleet());
    // vehicles that are not on this account are added for this view only (like the dealer portal)
    data.devices.forEach((device) => {
      if (!ownDevices[device.id] || portal[device.id]) dispatch(devicesActions.addPortal(device));
    });
    dispatch(sessionActions.updatePositions(data.positions));
    const deviceIds =
      option.id === ALL
        ? data.devices.map((d) => d.id)
        : data.devices
            .filter((d) => (data.owners[d.id] || []).includes(option.id))
            .map((d) => d.id);
    dispatch(
      devicesActions.setCustomer({
        userId: option.id,
        name: option.id === ALL ? "All, with customers' vehicles" : option.name,
        deviceIds,
      }),
    );
  });

  const options = [
    {
      id: ALL,
      name: "All, with customers' vehicles",
      deviceIds: (fleet?.devices || []).map((d) => d.id),
    },
    ...(customers || []).sort((a, b) => a.name.localeCompare(b.name)),
  ];

  return { customer, customers, fleet, load, selectCustomer, onlineOf, options };
};

export const ALL_CUSTOMERS = ALL;

export const CustomerSelector = () => {
  const { classes } = useStyles();
  const { customer, customers, load, selectCustomer, onlineOf, options } = useCustomerScope();
  // tree like the app: + / − opens the accounts under an account (sub-dealers, sub-customers); every level is
  // already loaded, so a branch opens at once
  const [open, setOpen] = useState(() => new Set());
  const children = useMemo(() => {
    const ids = new Set((customers || []).map((c) => c.id));
    const result = {};
    (customers || []).forEach((c) => {
      const parent = c.parentId != null && ids.has(c.parentId) ? c.parentId : 0;
      (result[parent] = result[parent] || []).push(c);
    });
    Object.values(result).forEach((items) => items.sort((a, b) => a.name.localeCompare(b.name)));
    return result;
  }, [customers]);
  const treeRows = useMemo(() => {
    const out = [options[0]];
    const walk = (parent, depth, seen) => {
      (children[parent] || []).forEach((c) => {
        if (seen.has(c.id)) return;
        const kids = (children[c.id] || []).length;
        out.push({ ...c, depth, kids });
        if (kids && open.has(c.id)) walk(c.id, depth + 1, new Set([...seen, c.id]));
      });
    };
    walk(0, 0, new Set());
    return out;
  }, [children, open, options]);
  const toggle = (event, id) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <Autocomplete
      className={classes.customer}
      size="small"
      options={options}
      loading={customers === null}
      onOpen={() => load()}
      slotProps={{ popper: { sx: { minWidth: 340 }, placement: 'bottom-start' } }}
      value={customer ? { id: customer.userId, name: customer.name } : null}
      isOptionEqualToValue={(option, value) => option.id === value.id}
      getOptionLabel={(option) => option.name || ''}
      getOptionKey={(option) => option.id}
      filterOptions={(items, { inputValue }) => {
        const q = inputValue.trim().toLowerCase();
        if (!q) return treeRows;
        const qd = digitsOf(q).replace(/^92/, '').replace(/^0/, '');
        return items.filter(
          (c) =>
            !q ||
            `${c.name} ${c.email || ''} ${c.phone || ''}`.toLowerCase().includes(q) ||
            (qd.length >= 3 && digitsOf(c.phone).includes(qd)),
        );
      }}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props} style={{ paddingLeft: 8 + (option.depth || 0) * 20 }}>
          {option.depth != null && (
            <Box
              component="span"
              sx={{ width: 26, flexShrink: 0, display: 'flex', alignItems: 'center' }}
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={(event) => option.kids && toggle(event, option.id)}
            >
              {option.kids > 0 &&
                (open.has(option.id) ? (
                  <IndeterminateCheckBoxIcon fontSize="small" color="primary" />
                ) : (
                  <AddBoxIcon fontSize="small" color="primary" />
                ))}
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={option.id === ALL ? 700 : 500} noWrap>
              {option.name}
              <Typography component="span" variant="body2" color="textSecondary">
                {` (${onlineOf(option.deviceIds || [])}/${(option.deviceIds || []).length})`}
              </Typography>
            </Typography>
            {option.id !== ALL && (
              <Typography variant="caption" color="textSecondary" noWrap component="div">
                {[option.email, option.phone].filter(Boolean).join(' • ')}
              </Typography>
            )}
          </Box>
        </li>
      )}
      onChange={(_, value) => selectCustomer(value)}
      renderInput={(params) => (
        <TextField {...params} placeholder="My vehicles (search customers)" />
      )}
    />
  );
};

export const DeviceSearch = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();
  const devices = useSelector((state) => state.devices.items);
  const options = useMemo(
    () => Object.values(devices).sort((a, b) => a.name.localeCompare(b.name)),
    [devices],
  );

  return (
    <Autocomplete
      className={classes.search}
      size="small"
      options={options}
      value={null}
      blurOnSelect
      clearOnBlur
      getOptionLabel={(option) => option.name}
      getOptionKey={(option) => option.id}
      filterOptions={(items, { inputValue }) => {
        const keyword = inputValue.toLowerCase();
        return items
          .filter((d) =>
            [d.name, d.uniqueId, d.phone, d.contact].some(
              (s) => s && s.toLowerCase().includes(keyword),
            ),
          )
          .slice(0, 50);
      }}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props}>
          <Box>
            <Typography variant="body2">{option.name}</Typography>
            <Typography variant="caption" color="textSecondary">
              {option.uniqueId}
              {option.phone ? ` • ${option.phone}` : ''}
            </Typography>
          </Box>
        </li>
      )}
      onChange={(_, value) => {
        if (value) {
          dispatch(devicesActions.selectId(value.id));
          navigate('/');
        }
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          size="small"
          placeholder={t('xmSearchPlaceholder')}
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps?.input,
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      )}
    />
  );
};

export const LanguageSelector = ({ globe }) => {
  const dispatch = useDispatch();
  const { languages, language, setLocalLanguage } = useLocalization();
  const user = useSelector((state) => state.session.user);
  const serverLanguage = useSelector((state) => state.session.server.attributes.language);

  const changeLanguage = useCatch(async (value) => {
    setLocalLanguage(value);
    const response = await fetchOrThrow(`api/users/${user.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...user, attributes: { ...user.attributes, language: value } }),
    });
    dispatch(sessionActions.updateUser(await response.json()));
  });

  if (serverLanguage || user.readonly) {
    return null;
  }
  return (
    <Select
      size="small"
      value={language}
      onChange={(e) => changeLanguage(e.target.value)}
      startAdornment={
        globe ? (
          <LanguageIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
        ) : undefined
      }
      sx={
        globe
          ? {
              minWidth: 130,
              borderRadius: 999,
              fontWeight: 600,
              '& fieldset': { borderColor: 'divider' },
            }
          : { minWidth: 130 }
      }
    >
      {Object.entries(languages).map(([code, { name }]) => (
        <MenuItem key={code} value={code}>
          {name}
        </MenuItem>
      ))}
    </Select>
  );
};

export const UserMenu = ({ onClassic }) => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const t = useTranslation();
  const logout = useLogout();
  const admin = useAdministrator();
  const readonly = useRestriction('readonly');
  const user = useSelector((state) => state.session.user);
  const [anchorEl, setAnchorEl] = useState(null);

  const go = (path) => {
    setAnchorEl(null);
    navigate(path);
  };

  return (
    <>
      <Button
        className={classes.user}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        endIcon={<KeyboardArrowDownIcon />}
      >
        <Avatar className={classes.avatar}>{(user.name || '?').charAt(0).toUpperCase()}</Avatar>
        <Box component="span" sx={{ ml: 1, display: { xs: 'none', lg: 'inline' } }}>
          {user.name}
        </Box>
      </Button>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {onClassic && (
          <MenuItem
            onClick={() => {
              setAnchorEl(null);
              onClassic();
            }}
          >
            <ListItemIcon>
              <ViewQuiltIcon fontSize="small" />
            </ListItemIcon>
            Classic design
          </MenuItem>
        )}
        {!readonly && (
          <MenuItem onClick={() => go(`/settings/user/${user.id}`)}>
            <ListItemIcon>
              <PersonIcon fontSize="small" />
            </ListItemIcon>
            {t('settingsUser')}
          </MenuItem>
        )}
        <MenuItem onClick={() => go('/settings/preferences')}>
          <ListItemIcon>
            <TuneIcon fontSize="small" />
          </ListItemIcon>
          {t('sharedPreferences')}
        </MenuItem>
        {!readonly && (
          <MenuItem onClick={() => go('/settings/notifications')}>
            <ListItemIcon>
              <NotificationsIcon fontSize="small" />
            </ListItemIcon>
            {t('sharedNotifications')}
          </MenuItem>
        )}
        {admin && (
          <MenuItem onClick={() => go('/settings/integrations')}>
            <ListItemIcon>
              <AdminPanelSettingsIcon fontSize="small" />
            </ListItemIcon>
            {t('xmApiSettings')}
          </MenuItem>
        )}
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchorEl(null);
            logout();
          }}
        >
          <ListItemIcon>
            <LogoutIcon fontSize="small" color="error" />
          </ListItemIcon>
          <Typography color="error">{t('loginLogout')}</Typography>
        </MenuItem>
      </Menu>
    </>
  );
};

const AppHeader = () => {
  const { classes } = useStyles();
  const navigate = useNavigate();
  const t = useTranslation();
  const manager = useManager();
  const readonly = useRestriction('readonly');
  const title = useSelector((state) => state.session.server.attributes.title);
  const [, setUi] = useUiMode();

  return (
    <header className={classes.root}>
      <div className={classes.brand} onClick={() => navigate('/')}>
        <img className={classes.brandIcon} src={xmartIcon} alt="" />
        {title ? (
          <Typography className={classes.brandText}>{title}</Typography>
        ) : (
          <Typography className={classes.brandText}>
            XMart <span>Track</span>
          </Typography>
        )}
      </div>
      {manager && (
        <>
          <Typography variant="body2" className={classes.label}>
            {t('xmCurrentCustomer')}
          </Typography>
          <CustomerSelector />
        </>
      )}
      <div className={classes.spacer} />
      <DeviceSearch />
      {!readonly && (
        <Button variant="outlined" onClick={() => navigate('/settings/devices')}>
          {t('deviceTitle')}
        </Button>
      )}
      {manager && (
        <Button variant="outlined" onClick={() => navigate('/dealer')}>
          {t('xmCustomer')}
        </Button>
      )}
      <Button
        variant="contained"
        disableElevation
        sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
        onClick={() => setUi('new')}
      >
        New UI
      </Button>
      <LanguageSelector />
      <UserMenu />
    </header>
  );
};

export default AppHeader;
