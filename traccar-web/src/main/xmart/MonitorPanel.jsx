import { useMemo, useState, useEffect, useReducer } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { List } from 'react-window';
import {
  Box,
  Checkbox,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  OutlinedInput,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import SearchIcon from '@mui/icons-material/Search';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutlined';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import ArrowRightIcon from '@mui/icons-material/ArrowRight';
import HistoryIcon from '@mui/icons-material/History';
import NearMeIcon from '@mui/icons-material/NearMe';
import TerminalIcon from '@mui/icons-material/Terminal';
import ArticleIcon from '@mui/icons-material/Article';
import EditIcon from '@mui/icons-material/Edit';
import AssessmentIcon from '@mui/icons-material/Assessment';
import PowerSettingsNewIcon from '@mui/icons-material/PowerSettingsNew';
import PowerIcon from '@mui/icons-material/Power';
import KeyIcon from '@mui/icons-material/VpnKey';
import ErrorIcon from '@mui/icons-material/Error';
import { devicesActions } from '../../store';
import { useTranslation } from '../../common/components/LocalizationProvider';
import { useDeviceReadonly, useRestriction } from '../../common/util/permissions';
import usePersistedState from '../../common/util/usePersistedState';
import { useAsyncTask } from '../../reactHelper';
import fetchOrThrow from '../../common/util/fetchOrThrow';
import {
  getDeviceState,
  isExpired,
  stateColors,
  stateInfo,
  stateLabels,
  stateTab,
} from '../../common/util/xmartStatus';
import ScheduleIcon from '@mui/icons-material/Schedule';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import RouteIcon from '@mui/icons-material/Route';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import EngineControlDialog from '../../common/components/xmart/EngineControlDialog';
import QuickAddDeviceDialog from '../../common/components/xmart/QuickAddDeviceDialog';
import TrackerSmsDialog from '../../common/components/xmart/TrackerSmsDialog';
import SmsIcon from '@mui/icons-material/Sms';

const HEADER_ROW = 40;
const DEVICE_ROW = 70;

const tabStatuses = {
  all: [],
  online: ['online'],
  offline: ['offline'],
  inactive: ['inactive'],
};

const useStyles = makeStyles()((theme) => ({
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    width: '100%',
    backgroundColor: theme.palette.background.paper,
  },
  searchRow: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5, 1.5, 0.5),
  },
  tabs: {
    minHeight: 40,
    borderBottom: `1px solid ${theme.palette.divider}`,
    '& .MuiTab-root': {
      minHeight: 40,
      minWidth: 0,
      padding: theme.spacing(0, 1.5),
      textTransform: 'none',
      fontWeight: 600,
    },
  },
  toolsRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: theme.spacing(0, 1.5),
    borderBottom: `1px solid ${theme.palette.divider}`,
    '& .MuiFormControlLabel-label': {
      fontSize: '0.85rem',
    },
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  groupRow: {
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0, 1),
    cursor: 'pointer',
    fontWeight: 600,
    backgroundColor: theme.palette.action.hover,
    userSelect: 'none',
  },
  deviceRow: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    padding: theme.spacing(0, 0.5, 0, 1.5),
    cursor: 'pointer',
    borderBottom: `1px solid ${theme.palette.divider}`,
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
  },
  selected: {
    backgroundColor: `${theme.palette.primary.main}1F`,
    '&:hover': {
      backgroundColor: `${theme.palette.primary.main}29`,
    },
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: '50%',
    flexShrink: 0,
  },
  deviceText: {
    flex: 1,
    minWidth: 0,
  },
  deviceName: {
    fontWeight: 600,
    fontSize: '0.875rem',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  details: {
    fontSize: '0.72rem',
    fontWeight: 600,
    color: theme.palette.text.primary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    marginTop: 2,
  },
  deviceSub: {
    fontSize: '0.75rem',
    color: theme.palette.text.secondary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  stateText: {
    fontSize: '0.75rem',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    textAlign: 'right',
  },
  icons: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
  },
  mobileRoot: {
    backgroundColor: theme.palette.background.default,
  },
  mobileSearch: {
    borderRadius: 24,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.06)',
    '& fieldset': { border: 'none' },
  },
  mobileTabs: {
    minHeight: 36,
    border: 'none',
    padding: theme.spacing(0.5, 1.5),
    '& .MuiTabs-indicator': { display: 'none' },
    '& .MuiTab-root': {
      minHeight: 34,
      borderRadius: 18,
      margin: theme.spacing(0, 0.25),
      fontSize: '0.85rem',
      textTransform: 'none',
      fontWeight: 600,
      color: theme.palette.text.secondary,
    },
    '& .Mui-selected': {
      backgroundColor: theme.palette.primary.main,
      color: `${theme.palette.primary.contrastText} !important`,
      boxShadow: '0 4px 12px rgba(0, 112, 128, 0.3)',
    },
  },
  mobileTools: {
    borderBottom: 'none',
  },
  cardWrap: {
    padding: theme.spacing(0.75, 1.5),
    boxSizing: 'border-box',
  },
  card: {
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    padding: theme.spacing(0, 0.5, 0, 1.25),
    borderRadius: 16,
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 3px 14px rgba(15, 23, 42, 0.07)',
    cursor: 'pointer',
    transition: 'transform 120ms ease, box-shadow 120ms ease',
    '&:active': {
      transform: 'scale(0.985)',
    },
  },
  cardSelected: {
    boxShadow: `0 0 0 2px ${theme.palette.primary.main}, 0 6px 18px rgba(0, 112, 128, 0.2)`,
  },
  carAvatar: {
    width: 46,
    height: 46,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  statePill: {
    padding: theme.spacing(0.25, 1),
    borderRadius: 12,
    '& .MuiTypography-root': {
      fontSize: '0.75rem',
    },
  },
  mobileGroup: {
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0, 1.5),
    color: theme.palette.text.secondary,
    cursor: 'pointer',
    userSelect: 'none',
  },
  empty: {
    padding: theme.spacing(4),
    textAlign: 'center',
    color: theme.palette.text.secondary,
  },
}));

const DeviceStateText = ({ device, position }) => {
  const { classes } = useStyles();
  const state = getDeviceState(device, position);
  const text = state === 'offline' && isExpired(device) ? 'Expired' : stateLabels[state];
  return (
    <Typography className={classes.stateText} style={{ color: stateColors[state] }}>
      {text}
    </Typography>
  );
};

// badge under the car: speed while moving, else how long in this state (like WanWay / Tracksolid)
const StateBadge = ({ info }) =>
  info.badge ? (
    <span
      style={{
        display: 'block',
        marginTop: 3,
        fontSize: 10.5,
        fontWeight: 700,
        lineHeight: '14px',
        padding: '0 4px',
        borderRadius: 5,
        border: `1px solid ${stateColors[info.state]}`,
        color: stateColors[info.state],
        whiteSpace: 'nowrap',
        textAlign: 'center',
      }}
    >
      {info.badge}
    </span>
  ) : null;

const detailIcons = { start: ScheduleIcon, for: TimerIcon, km: RouteIcon, none: InfoOutlinedIcon };
const StateDetails = ({ info, className }) => (
  <div className={className}>
    {info.details.map((d) => {
      const Icon = detailIcons[d.key] || ScheduleIcon;
      return (
        <span
          key={d.key}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginRight: 10 }}
        >
          <Icon sx={{ fontSize: 13 }} />
          {d.text}
        </span>
      );
    })}
  </div>
);

const Row = ({ index, style, rows, onToggleGroup, onMenu, mobile }) => {
  const { classes, cx } = useStyles();
  const dispatch = useDispatch();
  const t = useTranslation();
  const row = rows[index];
  const selectedId = useSelector((state) => state.devices.selectedId);
  const position = useSelector((state) =>
    row.type === 'device' ? state.session.positions[row.device.id] : null,
  );

  if (row.type === 'group' && mobile) {
    return (
      <div style={style} className={classes.mobileGroup} onClick={() => onToggleGroup(row.key)}>
        {row.collapsed ? (
          <ArrowRightIcon fontSize="small" />
        ) : (
          <ArrowDropDownIcon fontSize="small" />
        )}
        <Typography variant="caption" fontWeight={700} sx={{ letterSpacing: '0.04em' }}>
          {`${row.name.toUpperCase()} (${row.count})`}
        </Typography>
      </div>
    );
  }

  if (row.type === 'group') {
    return (
      <div style={style} className={classes.groupRow} onClick={() => onToggleGroup(row.key)}>
        {row.collapsed ? <ArrowRightIcon /> : <ArrowDropDownIcon />}
        <Typography variant="body2" fontWeight={600}>
          {`${row.name} (${row.count})`}
        </Typography>
      </div>
    );
  }

  const { device } = row;
  const info = stateInfo(device, position);
  const { state } = info;
  const attributes = position?.attributes || {};

  if (mobile) {
    return (
      <div style={style} className={classes.cardWrap}>
        <div
          className={cx(classes.card, selectedId === device.id && classes.cardSelected)}
          onClick={() => dispatch(devicesActions.selectId(device.id))}
        >
          <span
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 58 }}
          >
            <span
              className={classes.carAvatar}
              style={{ backgroundColor: `${stateColors[state]}1F`, color: stateColors[state] }}
            >
              <DirectionsCarIcon />
            </span>
            <StateBadge info={info} />
          </span>
          <div className={classes.deviceText}>
            <Typography className={classes.deviceName} sx={{ fontSize: '0.95rem' }}>
              {device.name}
            </Typography>
            <Typography className={classes.deviceSub}>
              {device.uniqueId}
              {attributes.hasOwnProperty('ignition') &&
                ` • ${t('xmAcc')} ${attributes.ignition ? t('xmAccOn') : t('xmAccOff')}`}
            </Typography>
            <StateDetails info={info} className={classes.details} />
          </div>
          <span
            className={classes.statePill}
            style={{ backgroundColor: `${stateColors[state]}17` }}
          >
            <DeviceStateText device={device} position={position} />
          </span>
          <IconButton
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              onMenu(e.currentTarget, device.id);
            }}
          >
            <MoreVertIcon fontSize="small" />
          </IconButton>
        </div>
      </div>
    );
  }

  return (
    <div
      style={style}
      className={cx(classes.deviceRow, selectedId === device.id && classes.selected)}
      onClick={() => dispatch(devicesActions.selectId(device.id))}
    >
      <span
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 54 }}
      >
        <DirectionsCarIcon style={{ color: stateColors[state] }} />
        <StateBadge info={info} />
      </span>
      <div className={classes.deviceText}>
        <Typography
          className={classes.deviceName}
          style={{ color: state === 'offline' ? stateColors.offline : undefined }}
        >
          {device.name}
        </Typography>
        <Typography className={classes.deviceSub}>{device.uniqueId}</Typography>
        <StateDetails info={info} className={classes.details} />
      </div>
      <div className={classes.icons}>
        {attributes.hasOwnProperty('alarm') && (
          <Tooltip title={t('eventAlarm')}>
            <ErrorIcon fontSize="small" color="error" />
          </Tooltip>
        )}
        {attributes.hasOwnProperty('ignition') && (
          <Tooltip title={`${t('xmAcc')} ${attributes.ignition ? t('xmAccOn') : t('xmAccOff')}`}>
            <KeyIcon
              fontSize="small"
              style={{ color: attributes.ignition ? stateColors.moving : stateColors.inactive }}
            />
          </Tooltip>
        )}
        {attributes.blocked && (
          <Tooltip title={t('xmEngineCut')}>
            <PowerSettingsNewIcon fontSize="small" color="error" />
          </Tooltip>
        )}
      </div>
      <DeviceStateText device={device} position={position} />
      <IconButton
        size="small"
        onClick={(e) => {
          e.stopPropagation();
          onMenu(e.currentTarget, device.id);
        }}
      >
        <MoreVertIcon fontSize="small" />
      </IconButton>
    </div>
  );
};

const MonitorPanel = ({
  devices,
  keyword,
  setKeyword,
  filter,
  setFilter,
  filterSort,
  setFilterSort,
  filterMap,
  setFilterMap,
}) => {
  const { classes, cx } = useStyles();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();

  const deviceReadonly = useDeviceReadonly();
  const readonly = useRestriction('readonly');
  const limitCommands = useRestriction('limitCommands');
  const disableReports = useRestriction('disableReports');

  const allDevices = useSelector((state) => state.devices.items);
  const positions = useSelector((state) => state.session.positions);
  const customer = useSelector((state) => state.devices.customer);
  const groups = useSelector((state) => state.groups.items);

  const [collapsed, setCollapsed] = usePersistedState('xmCollapsedGroups', []);
  const [menu, setMenu] = useState(null);
  const [optionsAnchor, setOptionsAnchor] = useState(null);
  const [engine, setEngine] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [trackerSmsId, setTrackerSmsId] = useState(null);

  const [, forceUpdate] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    const interval = setInterval(forceUpdate, 15000); // "25m27s" style times stay current
    return () => clearInterval(interval);
  }, []);

  useAsyncTask(
    async ({ signal }) => {
      const response = await fetchOrThrow('api/devices', { signal });
      dispatch(devicesActions.refresh(await response.json()));
    },
    [dispatch],
  );

  const tab =
    Object.entries(tabStatuses).find(
      ([, statuses]) => statuses.join() === (filter.statuses || []).join(),
    )?.[0] || 'all';

  const counts = useMemo(() => {
    const customerIds = customer ? new Set(customer.deviceIds) : null;
    const lower = keyword.toLowerCase();
    const result = { all: 0, online: 0, offline: 0, inactive: 0 };
    Object.values(allDevices)
      .filter((d) => !customerIds || customerIds.has(d.id))
      .filter((d) =>
        [d.name, d.uniqueId, d.phone, d.model, d.contact].some(
          (s) => s && s.toLowerCase().includes(lower),
        ),
      )
      .forEach((d) => {
        result.all += 1;
        result[stateTab(getDeviceState(d, positions[d.id]))] += 1;
      });
    return result;
  }, [allDevices, customer, keyword, positions]);

  const rows = useMemo(() => {
    const byGroup = new Map();
    devices.forEach((device) => {
      const key = device.groupId && groups[device.groupId] ? device.groupId : 0;
      if (!byGroup.has(key)) byGroup.set(key, []);
      byGroup.get(key).push(device);
    });
    const keys = [...byGroup.keys()].sort((a, b) => {
      if (a === 0) return 1;
      if (b === 0) return -1;
      return groups[a].name.localeCompare(groups[b].name);
    });
    const result = [];
    keys.forEach((key) => {
      const items = byGroup.get(key);
      const isCollapsed = collapsed.includes(key);
      result.push({
        type: 'group',
        key,
        name: key ? groups[key].name : t('xmUngrouped'),
        count: items.length,
        collapsed: isCollapsed,
      });
      if (!isCollapsed) {
        items.forEach((device) => result.push({ type: 'device', device }));
      }
    });
    return result;
  }, [devices, groups, collapsed, t]);

  const toggleGroup = (key) =>
    setCollapsed((previous) =>
      previous.includes(key) ? previous.filter((it) => it !== key) : [...previous, key],
    );

  const menuAction = (callback) => () => {
    const { deviceId } = menu;
    setMenu(null);
    callback(deviceId);
  };

  return (
    <div className={cx(classes.root, mobile && classes.mobileRoot)}>
      <div className={classes.searchRow}>
        <OutlinedInput
          size="small"
          fullWidth
          className={mobile ? classes.mobileSearch : undefined}
          placeholder={t('xmSearchPlaceholder')}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          endAdornment={
            <InputAdornment position="end">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          }
        />
        <Tooltip title={t('sharedAdd')}>
          <span>
            <IconButton
              color="primary"
              data-testid="xm-add-device"
              onClick={() => setAddOpen(true)}
              disabled={deviceReadonly}
            >
              <AddCircleOutlineIcon />
            </IconButton>
          </span>
        </Tooltip>
        <IconButton onClick={(e) => setOptionsAnchor(e.currentTarget)}>
          <MoreVertIcon />
        </IconButton>
      </div>
      <Tabs
        className={mobile ? classes.mobileTabs : classes.tabs}
        value={tab}
        variant={mobile ? 'scrollable' : 'fullWidth'}
        scrollButtons={false}
        onChange={(_, value) => setFilter({ ...filter, statuses: tabStatuses[value] })}
      >
        <Tab value="all" label={`${t('xmAll')}(${counts.all})`} />
        <Tab value="online" label={`${t('xmOnline')}(${counts.online})`} />
        <Tab value="offline" label={`${t('xmOffline')}(${counts.offline})`} />
        <Tab value="inactive" label={`${t('xmInactive')}(${counts.inactive})`} />
      </Tabs>
      <div className={cx(classes.toolsRow, mobile && classes.mobileTools)}>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={filterMap}
              onChange={(e) => setFilterMap(e.target.checked)}
            />
          }
          label={t('sharedFilterMap')}
        />
        <Typography variant="caption" color="textSecondary">
          {`${t('xmTotal')}: ${devices.length}`}
        </Typography>
      </div>
      <div className={classes.list}>
        {rows.length ? (
          <List
            rowComponent={Row}
            rowCount={rows.length}
            rowHeight={(index) => {
              if (rows[index].type === 'group') return mobile ? 34 : HEADER_ROW;
              return mobile ? 96 : DEVICE_ROW;
            }}
            rowProps={{
              rows,
              mobile,
              onToggleGroup: toggleGroup,
              onMenu: (anchorEl, deviceId) => setMenu({ anchorEl, deviceId }),
            }}
            overscanCount={8}
          />
        ) : (
          <Typography className={classes.empty}>{t('xmNoDevices')}</Typography>
        )}
      </div>

      <Menu
        anchorEl={optionsAnchor}
        open={Boolean(optionsAnchor)}
        onClose={() => setOptionsAnchor(null)}
      >
        <MenuItem disabled>
          <Typography variant="caption">{t('sharedSortBy')}</Typography>
        </MenuItem>
        {[
          ['', t('xmDefaultSort')],
          ['name', t('sharedName')],
          ['lastUpdate', t('deviceLastUpdate')],
        ].map(([value, label]) => (
          <MenuItem
            key={value}
            selected={filterSort === value}
            onClick={() => {
              setFilterSort(value);
              setOptionsAnchor(null);
            }}
          >
            {label}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem
          onClick={() => {
            setCollapsed([]);
            setOptionsAnchor(null);
          }}
        >
          {t('xmExpandAll')}
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={menu?.anchorEl}
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      >
        <MenuItem onClick={menuAction((id) => navigate(`/replay?deviceId=${id}`))}>
          <ListItemIcon>
            <HistoryIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('xmPlayback')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={menuAction((id) => navigate(`/tracking/${id}`))}>
          <ListItemIcon>
            <NearMeIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('xmTracking')}</ListItemText>
        </MenuItem>
        {!limitCommands && (
          <MenuItem onClick={menuAction((id) => navigate(`/settings/device/${id}/command`))}>
            <ListItemIcon>
              <TerminalIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('xmCommands')}</ListItemText>
          </MenuItem>
        )}
        <MenuItem
          onClick={menuAction((id) => {
            dispatch(devicesActions.selectId(id));
          })}
        >
          <ListItemIcon>
            <ArticleIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t('xmDetails')}</ListItemText>
        </MenuItem>
        {!deviceReadonly && (
          <MenuItem onClick={menuAction((id) => navigate(`/settings/device/${id}`))}>
            <ListItemIcon>
              <EditIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('sharedEdit')}</ListItemText>
          </MenuItem>
        )}
        {!disableReports && (
          <MenuItem onClick={menuAction((id) => navigate(`/reports/combined?deviceId=${id}`))}>
            <ListItemIcon>
              <AssessmentIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('xmViewReport')}</ListItemText>
          </MenuItem>
        )}
        {!readonly && !limitCommands && (
          <MenuItem onClick={menuAction((id) => setTrackerSmsId(id))}>
            <ListItemIcon>
              <SmsIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('xmTrackerSms')}</ListItemText>
          </MenuItem>
        )}
        {!readonly && !limitCommands && <Divider />}
        {!readonly && !limitCommands && (
          <MenuItem onClick={menuAction((id) => setEngine({ deviceId: id, action: 'engineStop' }))}>
            <ListItemIcon>
              <PowerSettingsNewIcon fontSize="small" color="error" />
            </ListItemIcon>
            <ListItemText slotProps={{ primary: { color: 'error' } }}>
              {t('xmEngineCut')}
            </ListItemText>
          </MenuItem>
        )}
        {!readonly && !limitCommands && (
          <MenuItem
            onClick={menuAction((id) => setEngine({ deviceId: id, action: 'engineResume' }))}
          >
            <ListItemIcon>
              <PowerIcon fontSize="small" color="success" />
            </ListItemIcon>
            <ListItemText>{t('xmEngineRestore')}</ListItemText>
          </MenuItem>
        )}
      </Menu>
      <Box>
        <QuickAddDeviceDialog open={addOpen} onClose={() => setAddOpen(false)} />
        <TrackerSmsDialog deviceId={trackerSmsId} onClose={() => setTrackerSmsId(null)} />
        <EngineControlDialog
          deviceId={engine?.deviceId}
          action={engine?.action}
          onClose={() => setEngine(null)}
        />
      </Box>
    </div>
  );
};

export default MonitorPanel;
