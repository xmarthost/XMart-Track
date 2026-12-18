import { useEffect, useReducer, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { List } from 'react-window';
import {
  Checkbox,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  OutlinedInput,
  Tooltip,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import SearchIcon from '@mui/icons-material/Search';
import SortIcon from '@mui/icons-material/Sort';
import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import PlaceIcon from '@mui/icons-material/PlaceOutlined';
import RouteIcon from '@mui/icons-material/Route';
import SpeedIcon from '@mui/icons-material/Speed';
import UpdateIcon from '@mui/icons-material/Update';
import TimerIcon from '@mui/icons-material/TimerOutlined';
import VisibilityIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOffOutlined';
import VideocamIcon from '@mui/icons-material/Videocam';
import { videoChannels } from '../common/components/xmart/trackerSetup';
import { devicesActions } from '../store';
import AddressValue from '../common/components/AddressValue';
import { statusColor, statusLabel, stopSince, iconState } from './liveState';
import { vehicleIconUrl, vehicleTypeOf } from './vehicleTypes';
import { ago, kmh, pktTime, span } from './format';

export const LIST_WIDTH = 340;
const CARD_HEIGHT = 128;

const useStyles = makeStyles()((theme) => ({
  root: {
    width: LIST_WIDTH,
    minWidth: LIST_WIDTH,
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: theme.palette.background.default,
    borderRight: `1px solid ${theme.palette.divider}`,
  },
  search: {
    display: 'flex',
    gap: theme.spacing(0.5),
    alignItems: 'center',
    padding: theme.spacing(1.25, 1.25, 0.75),
  },
  input: {
    borderRadius: 10,
    backgroundColor: theme.palette.background.paper,
    fontSize: '0.85rem',
  },
  chips: {
    display: 'flex',
    gap: theme.spacing(0.5),
    flexWrap: 'wrap',
    padding: theme.spacing(0, 1.25, 1),
  },
  chip: {
    fontSize: '0.72rem',
    fontWeight: 700,
    padding: '3px 8px',
    borderRadius: 8,
    cursor: 'pointer',
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
    userSelect: 'none',
  },
  list: { flex: 1, minHeight: 0 },
  wrap: {
    padding: theme.spacing(0.6, 1.25),
    boxSizing: 'border-box',
  },
  card: {
    height: '100%',
    boxSizing: 'border-box',
    borderRadius: 12,
    padding: theme.spacing(1, 1.25),
    backgroundColor: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`,
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    transition: 'box-shadow 120ms, border-color 120ms',
    '&:hover': { boxShadow: '0 4px 14px rgba(15,23,42,0.08)' },
  },
  selected: {
    borderColor: theme.palette.primary.main,
    boxShadow: `0 0 0 1px ${theme.palette.primary.main}, 0 6px 16px rgba(0,112,128,0.15)`,
  },
  top: { display: 'flex', alignItems: 'center', gap: 8 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  name: {
    fontWeight: 800,
    fontSize: '0.86rem',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    minWidth: 0,
  },
  pill: {
    fontSize: '0.66rem',
    fontWeight: 700,
    padding: '1px 7px',
    borderRadius: 6,
    whiteSpace: 'nowrap',
  },
  dot: { width: 8, height: 8, borderRadius: '50%', marginLeft: 'auto', flexShrink: 0 },
  address: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontSize: '0.72rem',
    color: theme.palette.text.secondary,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    '& span': { overflow: 'hidden', textOverflow: 'ellipsis' },
  },
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 4,
    marginTop: 'auto',
    paddingTop: 6,
    borderTop: `1px dashed ${theme.palette.divider}`,
  },
  stat: { minWidth: 0 },
  statLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
    fontSize: '0.6rem',
    color: theme.palette.text.secondary,
    whiteSpace: 'nowrap',
    '& svg': { fontSize: 11, color: theme.palette.primary.main },
  },
  statValue: { fontSize: '0.74rem', fontWeight: 700, whiteSpace: 'nowrap' },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    padding: theme.spacing(0.75, 1.5),
    borderTop: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
    fontSize: '0.72rem',
    color: theme.palette.text.secondary,
  },
  empty: { padding: theme.spacing(4), textAlign: 'center', color: theme.palette.text.secondary },
}));

const Stat = ({ icon, label, value, color }) => {
  const { classes } = useStyles();
  return (
    <div className={classes.stat}>
      <div className={classes.statLabel}>
        {icon}
        {label}
      </div>
      <div className={classes.statValue} style={color ? { color } : undefined}>
        {value}
      </div>
    </div>
  );
};

const Card = ({ index, style, rows, todayKm, hidden, onToggleHidden }) => {
  const { classes, cx } = useStyles();
  const dispatch = useDispatch();
  const { device, status } = rows[index];
  const selected = useSelector((state) => state.devices.selectedId === device.id);
  const position = useSelector((state) => state.session.positions[device.id]);
  const color = statusColor[status];
  const moving = status === 'moving';
  const since = moving ? null : stopSince(device, position);
  const today = todayKm[device.id]?.distance;
  const visible = !hidden.includes(device.id);

  return (
    <div style={style} className={classes.wrap}>
      <div
        className={cx(classes.card, selected && classes.selected)}
        onClick={() => dispatch(devicesActions.selectId(device.id))}
      >
        <div className={classes.top}>
          <Checkbox
            size="small"
            checked={visible}
            icon={<VisibilityOffIcon fontSize="small" />}
            checkedIcon={<VisibilityIcon fontSize="small" />}
            sx={{ p: 0.25 }}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onToggleHidden(device.id)}
            title={visible ? 'Shown on the map (click to hide)' : 'Hidden from the map'}
          />
          <span
            className={classes.avatar}
            style={{ backgroundColor: `${color}1A`, border: `1.5px solid ${color}` }}
          >
            <img
              src={vehicleIconUrl(vehicleTypeOf(device), iconState(status), 24)}
              width={24}
              height={24}
              alt=""
            />
          </span>
          <Typography className={classes.name}>{device.name}</Typography>
          {videoChannels(device) > 0 && (
            <Tooltip title="Video camera">
              <VideocamIcon sx={{ fontSize: 18, color: '#16a34a', flexShrink: 0 }} />
            </Tooltip>
          )}
          <span className={classes.pill} style={{ color, backgroundColor: `${color}1A` }}>
            {statusLabel[status]}
          </span>
          <span
            className={classes.dot}
            style={{ backgroundColor: device.status === 'online' ? '#22C55E' : '#CBD5E1' }}
          />
        </div>
        <div className={classes.address}>
          <PlaceIcon sx={{ fontSize: 14, flexShrink: 0 }} />
          <span>
            {position ? (
              <AddressValue
                latitude={position.latitude}
                longitude={position.longitude}
                originalAddress={position.address}
                auto
              />
            ) : (
              'No location yet'
            )}
          </span>
        </div>
        <div className={classes.stats}>
          <Stat
            icon={<RouteIcon />}
            label="Today km"
            value={today != null ? `${(today / 1000).toFixed(1)} km` : '-'}
          />
          <Stat
            icon={<SpeedIcon />}
            label="Speed"
            value={`${moving ? kmh(position?.speed) : 0} km/h`}
            color={moving ? color : undefined}
          />
          <Stat
            icon={<UpdateIcon />}
            label="Last update"
            value={ago(position?.fixTime || device.lastUpdate)}
          />
          <Stat
            icon={<TimerIcon />}
            label="Stop time"
            value={since ? span(Date.now() - new Date(since).getTime()) : '0s'}
          />
        </div>
      </div>
    </div>
  );
};

const SORTS = [
  ['', 'Default'],
  ['name', 'Name'],
  ['update', 'Last update'],
  ['speed', 'Speed'],
];

const VehicleList = ({
  rows,
  keyword,
  setKeyword,
  sort,
  setSort,
  todayKm,
  hidden,
  setHidden,
  onAdd,
  onClose,
}) => {
  const { classes } = useStyles();
  const selectedId = useSelector((state) => state.devices.selectedId);
  const [sortAnchor, setSortAnchor] = useState(null);
  const [updated, setUpdated] = useState(Date.now());
  const [, forceUpdate] = useReducer((x) => x + 1, 0);
  const [listRef, setListRef] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => {
      forceUpdate();
      setUpdated(Date.now());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // the selected vehicle (from the map or search) is scrolled into view
  useEffect(() => {
    if (!listRef || !selectedId) return;
    const index = rows.findIndex((r) => r.device.id === selectedId);
    if (index >= 0) listRef.scrollToRow({ index, align: 'smart', behavior: 'smooth' });
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [selectedId, listRef]);

  const toggleHidden = (id) =>
    setHidden(hidden.includes(id) ? hidden.filter((it) => it !== id) : [...hidden, id]);

  return (
    <div className={classes.root}>
      <div className={classes.search}>
        <OutlinedInput
          size="small"
          fullWidth
          className={classes.input}
          placeholder="Search name, plate, IMEI, SIM..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          startAdornment={
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          }
        />
        <Tooltip title="Sort">
          <IconButton size="small" onClick={(e) => setSortAnchor(e.currentTarget)}>
            <SortIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {onAdd && (
          <Tooltip title="Add device">
            <IconButton size="small" color="primary" onClick={onAdd}>
              <AddIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title="Hide the list">
          <IconButton size="small" onClick={onClose}>
            <ChevronLeftIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </div>
      <div className={classes.chips}>
        <span className={classes.chip} onClick={() => setHidden([])}>
          Show all on map
        </span>
        <span className={classes.chip} onClick={() => setHidden(rows.map((r) => r.device.id))}>
          Hide all
        </span>
        {hidden.length > 0 && (
          <span
            className={classes.chip}
            style={{ color: '#DC2626' }}
          >{`${hidden.length} hidden`}</span>
        )}
      </div>
      <div className={classes.list}>
        {rows.length ? (
          <List
            listRef={setListRef}
            rowComponent={Card}
            rowCount={rows.length}
            rowHeight={CARD_HEIGHT}
            rowProps={{ rows, todayKm, hidden, onToggleHidden: toggleHidden }}
            overscanCount={4}
          />
        ) : (
          <Typography className={classes.empty}>No vehicles match.</Typography>
        )}
      </div>
      <div className={classes.footer}>
        <span>{`Total Vehicles: ${rows.length}`}</span>
        <span>{`Updated ${pktTime(updated)}`}</span>
      </div>
      <Menu anchorEl={sortAnchor} open={Boolean(sortAnchor)} onClose={() => setSortAnchor(null)}>
        {SORTS.map(([value, label]) => (
          <MenuItem
            key={value}
            selected={sort === value}
            onClick={() => {
              setSort(value);
              setSortAnchor(null);
            }}
          >
            {label}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
};

export default VehicleList;
