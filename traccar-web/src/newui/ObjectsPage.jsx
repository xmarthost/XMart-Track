import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Button,
  ButtonBase,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  OutlinedInput,
  Select,
  TablePagination,
  Tooltip,
  Typography,
  Chip,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import DownloadIcon from '@mui/icons-material/Download';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import PlaceIcon from '@mui/icons-material/Place';
import HistoryIcon from '@mui/icons-material/History';
import { STATUS_ROWS, iconState, liveStatus, statusColor, statusLabel } from './liveState';
import { vehicleIconUrl, vehicleTypeLabel, vehicleTypeOf } from './vehicleTypes';
import { ago, pkt } from './format';
import { useDeviceReadonly, useManager } from '../common/util/permissions';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { devicesActions } from '../store';
import QuickAddDeviceDialog from '../common/components/xmart/QuickAddDeviceDialog';
import TransferDialog from '../common/components/xmart/TransferDialog';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    padding: theme.spacing(2),
    gap: theme.spacing(1.5),
    backgroundColor: theme.palette.background.default,
  },
  cards: {
    display: 'grid',
    gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))',
    gap: theme.spacing(1.25),
  },
  card: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.25),
    padding: theme.spacing(1.25, 1.5),
    borderRadius: 14,
    border: '2px solid transparent',
    backgroundColor: theme.palette.background.paper,
    boxShadow: '0 1px 3px rgba(15,23,42,0.08)',
    textAlign: 'left',
    justifyContent: 'flex-start',
  },
  cardBar: { width: 6, alignSelf: 'stretch', borderRadius: 3 },
  cardValue: { fontSize: '1.45rem', fontWeight: 800, lineHeight: 1.1 },
  cardLabel: { fontSize: '0.74rem', fontWeight: 600, color: theme.palette.text.secondary },
  toolbar: { display: 'flex', alignItems: 'center', gap: theme.spacing(1), flexWrap: 'wrap' },
  search: {
    width: 300,
    backgroundColor: theme.palette.background.paper,
    borderRadius: 10,
    fontSize: '0.85rem',
  },
  tableWrap: {
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    borderRadius: 12,
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.8rem',
    '& th': {
      position: 'sticky',
      top: 0,
      zIndex: 1,
      textAlign: 'left',
      fontSize: '0.7rem',
      letterSpacing: '0.04em',
      textTransform: 'uppercase',
      color: theme.palette.text.secondary,
      padding: '10px 10px',
      backgroundColor: theme.palette.background.paper,
      borderBottom: `1px solid ${theme.palette.divider}`,
      whiteSpace: 'nowrap',
    },
    '& td': {
      padding: '6px 10px',
      borderBottom: `1px solid ${theme.palette.divider}`,
      whiteSpace: 'nowrap',
    },
    '& tr:hover td': { backgroundColor: theme.palette.action.hover },
  },
  name: { display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 },
  pill: {
    padding: '2px 8px',
    borderRadius: 10,
    fontWeight: 700,
    fontSize: '0.72rem',
    color: '#fff',
  },
  bottom: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
}));

const ObjectsPage = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const readonly = useDeviceReadonly();
  const manager = useManager();
  const [transferring, setTransferring] = useState(false);

  const allDevices = useSelector((state) => state.devices.items);
  const customer = useSelector((state) => state.devices.customer);
  const positions = useSelector((state) => state.session.positions);
  const groups = useSelector((state) => state.groups.items);

  const [status, setStatus] = useState(location.state?.status || 'all');
  // vehicles whose subscription ends in the next 30 days (from the top bar), soonest first
  const [expiringOnly, setExpiringOnly] = useState(location.state?.sort === 'expiry');
  useEffect(() => {
    if (location.state?.status) setStatus(location.state.status);
    setExpiringOnly(location.state?.sort === 'expiry');
  }, [location.state]);
  const [group, setGroup] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(50);
  const [selected, setSelected] = useState([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(searchParams.get('add') === '1');

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setAdding(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const rows = useMemo(() => {
    const ids = customer ? new Set(customer.deviceIds) : null;
    return Object.values(allDevices)
      .filter((d) => !ids || ids.has(d.id))
      .map((device) => ({ device, status: liveStatus(device, positions[device.id]) }))
      .sort((a, b) => a.device.name.localeCompare(b.device.name, undefined, { numeric: true }));
  }, [allDevices, customer, positions]);

  const counts = useMemo(() => {
    const result = { all: rows.length };
    rows.forEach((r) => {
      result[r.status] = (result[r.status] || 0) + 1;
    });
    return result;
  }, [rows]);

  const expiryOf = (d) => (d.expirationTime ? new Date(d.expirationTime).getTime() : null);
  const filtered = rows.filter((r) => {
    const d = r.device;
    if (status !== 'all' && r.status !== status) return false;
    if (expiringOnly) {
      const t = expiryOf(d);
      if (!t || t <= Date.now() || t > Date.now() + 30 * 24 * 3600 * 1000) return false;
    }
    if (group !== 'all' && String(d.groupId || 0) !== group) return false;
    if (!keyword) return true;
    const text =
      `${d.name} ${d.uniqueId} ${d.phone || ''} ${d.model || ''} ${d.contact || ''}`.toLowerCase();
    return text.includes(keyword.toLowerCase());
  });

  if (expiringOnly) filtered.sort((a, b) => expiryOf(a.device) - expiryOf(b.device));

  useEffect(() => setPage(0), [status, group, keyword, expiringOnly]);

  const pageRows = filtered.slice(page * perPage, (page + 1) * perPage);
  const allOnPage = pageRows.length > 0 && pageRows.every((r) => selected.includes(r.device.id));

  const togglePage = () => {
    const ids = pageRows.map((r) => r.device.id);
    setSelected(
      allOnPage ? selected.filter((id) => !ids.includes(id)) : [...new Set([...selected, ...ids])],
    );
  };

  const exportCsv = () => {
    const lines = [
      ['Name', 'IMEI', 'SIM', 'Model', 'Group', 'Status', 'Last update', 'Expiry', 'Vehicle type'],
    ];
    filtered.forEach(({ device: d, status: s }) =>
      lines.push([
        d.name,
        d.uniqueId,
        d.phone || '',
        d.model || '',
        groups[d.groupId]?.name || '',
        statusLabel[s],
        d.lastUpdate ? pkt(d.lastUpdate) : '',
        d.expirationTime ? pkt(d.expirationTime) : '',
        vehicleTypeLabel(vehicleTypeOf(d)),
      ]),
    );
    const csv = lines
      .map((l) => l.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'objects.csv';
    link.click();
  };

  const deleteSelected = async () => {
    setBusy(true);
    try {
      for (const id of selected) {
        await fetchOrThrow(`api/devices/${id}`, { method: 'DELETE' });
        dispatch(devicesActions.remove(id));
      }
      setSelected([]);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  return (
    <div className={classes.root}>
      <div className={classes.cards}>
        {STATUS_ROWS.map((r) => (
          <ButtonBase
            key={r.key}
            className={classes.card}
            style={{ borderColor: status === r.key ? r.color : 'transparent' }}
            onClick={() => setStatus(r.key)}
          >
            <span className={classes.cardBar} style={{ backgroundColor: r.color }} />
            <span>
              <div className={classes.cardValue} style={{ color: r.color }}>
                {counts[r.key] || 0}
              </div>
              <div className={classes.cardLabel}>{r.key === 'all' ? 'Total' : r.label}</div>
            </span>
          </ButtonBase>
        ))}
      </div>

      <div className={classes.toolbar}>
        <OutlinedInput
          size="small"
          className={classes.search}
          placeholder="Search name, IMEI, SIM, model..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          startAdornment={
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          }
        />
        <Select
          size="small"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          sx={{ bgcolor: 'background.paper', minWidth: 150 }}
        >
          {STATUS_ROWS.map((r) => (
            <MenuItem key={r.key} value={r.key}>
              {r.key === 'all' ? 'All statuses' : r.label}
            </MenuItem>
          ))}
        </Select>
        <Select
          size="small"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          sx={{ bgcolor: 'background.paper', minWidth: 150 }}
        >
          <MenuItem value="all">All groups</MenuItem>
          <MenuItem value="0">No group</MenuItem>
          {Object.values(groups).map((g) => (
            <MenuItem key={g.id} value={String(g.id)}>
              {g.name}
            </MenuItem>
          ))}
        </Select>
        {expiringOnly && (
          <Chip
            color="warning"
            label="Expiring in 30 days"
            onDelete={() => setExpiringOnly(false)}
          />
        )}
        <div style={{ flex: 1 }} />
        {manager && selected.length > 0 && (
          <Button
            size="small"
            variant="contained"
            startIcon={<SwapHorizIcon />}
            onClick={() => setTransferring(true)}
          >
            Transfer ({selected.length})
          </Button>
        )}
        {!readonly && selected.length > 0 && (
          <Button
            size="small"
            color="error"
            variant="outlined"
            startIcon={<DeleteIcon />}
            onClick={() => setConfirm(true)}
          >
            Delete ({selected.length})
          </Button>
        )}
        <Button size="small" variant="outlined" startIcon={<DownloadIcon />} onClick={exportCsv}>
          Export
        </Button>
        {!readonly && (
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setAdding(true)}
          >
            Add device
          </Button>
        )}
      </div>

      <div className={classes.tableWrap}>
        <table className={classes.table}>
          <thead>
            <tr>
              {!readonly && (
                <th style={{ width: 36 }}>
                  <Checkbox size="small" sx={{ p: 0 }} checked={allOnPage} onChange={togglePage} />
                </th>
              )}
              <th>Name</th>
              <th>IMEI</th>
              <th>SIM</th>
              <th>Model</th>
              <th>Group</th>
              <th>Status</th>
              <th>Last update</th>
              <th>Expiry</th>
              <th>Vehicle type</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map(({ device: d, status: s }) => {
              const type = vehicleTypeOf(d);
              const expiry = d.expirationTime ? new Date(d.expirationTime).getTime() : null;
              const soon = expiry && expiry < Date.now() + 30 * 24 * 3600 * 1000;
              return (
                <tr key={d.id}>
                  {!readonly && (
                    <td>
                      <Checkbox
                        size="small"
                        sx={{ p: 0 }}
                        checked={selected.includes(d.id)}
                        onChange={() =>
                          setSelected(
                            selected.includes(d.id)
                              ? selected.filter((id) => id !== d.id)
                              : [...selected, d.id],
                          )
                        }
                      />
                    </td>
                  )}
                  <td>
                    <span className={classes.name}>
                      <img
                        src={vehicleIconUrl(type, iconState(s), 26)}
                        alt=""
                        width={26}
                        height={26}
                      />
                      {d.name}
                    </span>
                  </td>
                  <td>{d.uniqueId}</td>
                  <td>{d.phone || '-'}</td>
                  <td>{d.model || '-'}</td>
                  <td>{groups[d.groupId]?.name || '-'}</td>
                  <td>
                    <span className={classes.pill} style={{ backgroundColor: statusColor[s] }}>
                      {statusLabel[s]}
                    </span>
                  </td>
                  <td title={d.lastUpdate ? pkt(d.lastUpdate) : ''}>
                    {d.lastUpdate ? ago(d.lastUpdate) : 'never'}
                  </td>
                  <td
                    style={{
                      color: soon ? '#DC2626' : undefined,
                      fontWeight: soon ? 700 : undefined,
                    }}
                  >
                    {expiry
                      ? pkt(expiry, { day: 'numeric', month: 'short', year: 'numeric' })
                      : '-'}
                  </td>
                  <td>{vehicleTypeLabel(type)}</td>
                  <td>
                    <Tooltip title="Live on map">
                      <IconButton size="small" onClick={() => navigate(`/?device=${d.id}`)}>
                        <PlaceIcon fontSize="small" color="error" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Playback">
                      <IconButton size="small" onClick={() => navigate(`/replay?deviceId=${d.id}`)}>
                        <HistoryIcon fontSize="small" color="primary" />
                      </IconButton>
                    </Tooltip>
                    {!readonly && (
                      <Tooltip title="Edit">
                        <IconButton
                          size="small"
                          onClick={() => navigate(`/settings/device/${d.id}`)}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!pageRows.length && (
          <Typography color="textSecondary" sx={{ p: 6, textAlign: 'center' }}>
            No vehicle matches your filters.
          </Typography>
        )}
      </div>
      <div className={classes.bottom}>
        <Typography variant="body2" color="textSecondary">
          Showing {filtered.length ? page * perPage + 1 : 0}–
          {Math.min((page + 1) * perPage, filtered.length)} of {filtered.length}
          {selected.length ? ` · ${selected.length} selected` : ''}
        </Typography>
        <TablePagination
          component="div"
          count={filtered.length}
          page={page}
          onPageChange={(e, value) => setPage(value)}
          rowsPerPage={perPage}
          rowsPerPageOptions={[25, 50, 100, 250]}
          onRowsPerPageChange={(e) => {
            setPerPage(Number(e.target.value));
            setPage(0);
          }}
        />
      </div>

      <Dialog open={confirm} onClose={() => !busy && setConfirm(false)}>
        <DialogTitle>Delete {selected.length} vehicle(s)?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            These vehicles and their history will be removed for every user. This cannot be undone.
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, fontWeight: 700 }}>
            {selected
              .map((id) => allDevices[id]?.name)
              .filter(Boolean)
              .slice(0, 10)
              .join(', ')}
            {selected.length > 10 ? ` and ${selected.length - 10} more` : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)} disabled={busy}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={deleteSelected} disabled={busy}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
      <QuickAddDeviceDialog open={adding} onClose={() => setAdding(false)} />
      <TransferDialog
        open={transferring}
        deviceIds={selected}
        onClose={() => setTransferring(false)}
        onDone={() => setSelected([])}
      />
    </div>
  );
};

export default ObjectsPage;
