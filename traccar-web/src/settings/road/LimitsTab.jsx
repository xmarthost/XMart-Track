import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/Save';
import RefreshIcon from '@mui/icons-material/Refresh';
import { CITIES, roadFetch } from './roadApi';

const STATUSES = ['confirmed', 'to confirm', 'to collect', 'default'];

const listText = (value) => (Array.isArray(value) ? value.join(', ') : value || '');

const toList = (text) =>
  String(text || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const today = () => new Date().toISOString().slice(0, 10);

let rowCounter = 0;
const toRow = (rule) => {
  rowCounter += 1;
  return {
    ...rule,
    rowKey: `row-${rowCounter}`,
    names: listText(rule.names),
    refs: listText(rule.refs),
    highways: listText(rule.highways),
  };
};

const toRule = ({ rowKey, ...row }) => ({
  ...row,
  id: row.id || `adm-${rowKey}-${Date.now()}`,
  names: toList(row.names),
  refs: toList(row.refs),
  highways: toList(row.highways),
  city: row.city || null,
  car: Number(row.car) || 0,
  heavy: Number(row.heavy) || 0,
  priority: Number(row.priority) || 0,
});

const needsCheck = (status) => /to (confirm|collect)/i.test(status || '');

const columns = [
  { key: 'road', label: 'Road', width: 200 },
  { key: 'names', label: 'Names (comma, regex)', width: 200 },
  { key: 'refs', label: 'Refs', width: 90 },
  { key: 'highways', label: 'Highways', width: 140 },
  { key: 'city', label: 'City', width: 120, select: ['', ...CITIES] },
  { key: 'car', label: 'Car', width: 70, number: true },
  { key: 'heavy', label: 'Heavy', width: 70, number: true },
  { key: 'priority', label: 'Priority', width: 70, number: true },
  { key: 'source', label: 'Source', width: 180 },
  { key: 'status', label: 'Status', width: 130, select: STATUSES },
  { key: 'checked', label: 'Checked', width: 140, date: true },
];

const LimitsTab = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await roadFetch('/limits');
      setRows((Array.isArray(result) ? result : []).map(toRow));
      setDirty(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const update = (rowKey, key, value) => {
    setRows((list) =>
      list.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const next = { ...row, [key]: value };
        if (key !== 'checked') next.checked = today();
        return next;
      }),
    );
    setDirty(true);
  };

  const addRow = () => {
    setRows((list) => [
      ...list,
      toRow({
        road: '',
        names: [],
        refs: [],
        highways: [],
        city: 'Lahore',
        car: 60,
        heavy: 40,
        priority: 50,
        source: 'admin',
        status: 'to confirm',
        checked: today(),
      }),
    ]);
    setDirty(true);
  };

  const removeRow = (rowKey) => {
    setRows((list) => list.filter((row) => row.rowKey !== rowKey));
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const body = rows.map(toRule);
      const result = await roadFetch('/limits', { method: 'PUT', body });
      if (Array.isArray(result)) setRows(result.map(toRow));
      setDirty(false);
      setNotice({
        severity: 'success',
        text: `Saved ${body.length} rows. The voice uses them at once.`,
      });
    } catch (e) {
      setNotice({ severity: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const pending = rows.filter((row) => needsCheck(row.status)).length;

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Speed limit table: {rows.length} rows
          {pending > 0 && ` (${pending} to confirm)`}
        </Typography>
        <Button startIcon={<AddIcon />} onClick={addRow}>
          Add row
        </Button>
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={save}
          disabled={busy || !dirty}
        >
          Save table
        </Button>
        <Button startIcon={<RefreshIcon />} onClick={load} disabled={loading || busy}>
          Reload
        </Button>
        {(loading || busy) && <CircularProgress size={20} />}
      </Stack>
      <Typography variant="body2" color="text.secondary">
        This table is used first; OpenStreetMap limits only where no row matches; the default by
        road type last. Where sources differ, enter the lower number. A higher priority wins when
        several rows match. Rows to confirm are marked yellow. Each save is logged.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}
      {dirty && <Alert severity="warning">Not saved yet - press &quot;Save table&quot;.</Alert>}
      <TableContainer component={Paper} sx={{ maxHeight: 'calc(100vh - 340px)' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell key={c.key} sx={{ minWidth: c.width }}>
                  {c.label}
                </TableCell>
              ))}
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.rowKey}
                sx={
                  needsCheck(row.status)
                    ? { bgcolor: (theme) => alpha(theme.palette.warning.main, 0.15) }
                    : undefined
                }
              >
                {columns.map((c) => (
                  <TableCell key={c.key} sx={{ p: 0.5 }}>
                    <TextField
                      variant="standard"
                      size="small"
                      fullWidth
                      select={Boolean(c.select)}
                      type={c.number ? 'number' : c.date ? 'date' : 'text'}
                      value={row[c.key] ?? ''}
                      onChange={(e) => update(row.rowKey, c.key, e.target.value)}
                    >
                      {c.select &&
                        [...new Set([...c.select, row[c.key] || ''])].map((option) => (
                          <MenuItem key={option} value={option}>
                            {option || '(any)'}
                          </MenuItem>
                        ))}
                    </TextField>
                  </TableCell>
                ))}
                <TableCell sx={{ p: 0.5 }}>
                  <IconButton size="small" onClick={() => removeRow(row.rowKey)}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
};

export default LimitsTab;
