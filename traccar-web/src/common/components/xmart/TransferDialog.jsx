import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { useSelector } from 'react-redux';
import fetchOrThrow from '../../util/fetchOrThrow';

const STOCK = 0;

// accounts in tree order (dealer, then the accounts under it), each with its depth for the indent
export const treeOrder = (customers) => {
  const ids = new Set(customers.map((c) => c.id));
  const kids = new Map();
  customers.forEach((c) => {
    const parent = c.parentId != null && ids.has(c.parentId) ? c.parentId : 0;
    if (!kids.has(parent)) kids.set(parent, []);
    kids.get(parent).push(c);
  });
  const out = [];
  const walk = (parent, depth, seen) => {
    (kids.get(parent) || [])
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      .forEach((c) => {
        if (seen.has(c.id)) return;
        out.push({ ...c, depth });
        walk(c.id, depth + 1, new Set([...seen, c.id]));
      });
  };
  walk(0, 0, new Set());
  return out;
};

// Bulk transfer: the selected vehicles go to one customer / sub-customer / dealer, or back to my stock.
const TransferDialog = ({ open, deviceIds: chosen, onClose, onDone }) => {
  const me = useSelector((state) => state.session.user);
  const devices = useSelector((state) => state.devices.items);
  const [customers, setCustomers] = useState(null);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  // kept when the dialog opens: the page clears its selection after the transfer
  const [deviceIds, setDeviceIds] = useState([]);

  useEffect(() => {
    if (!open) return;
    setDeviceIds(chosen || []);
    setTarget(null);
    setError(null);
    setResult(null);
    setCustomers(null);
    fetchOrThrow('api/xmart/dealer')
      .then((r) => r.json())
      .then((data) => setCustomers((data.customers || []).filter((c) => !c.disabled)))
      .catch((e) => {
        setCustomers([]);
        setError(e.message);
      });
  }, [open]); // eslint-disable-line @eslint-react/exhaustive-deps

  const options = useMemo(
    () => [
      { id: STOCK, name: `My account (stock) - ${me?.name || ''}`, depth: 0 },
      ...treeOrder(customers || []),
    ],
    [customers, me],
  );

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetchOrThrow('api/xmart/dealer/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: target.id === STOCK ? me.id : target.id,
          deviceIds,
          imeis: [],
        }),
      });
      const data = await response.json();
      setResult(data.moved?.length || 0);
      onDone?.(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const names = deviceIds.map((id) => devices[id]?.name || id);

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} fullWidth maxWidth="sm">
      <DialogTitle>Transfer {deviceIds.length} vehicle(s)</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
          {names.slice(0, 10).join(', ')}
          {names.length > 10 ? ` and ${names.length - 10} more` : ''}
        </Typography>
        {result == null ? (
          <>
            <Autocomplete
              options={options}
              loading={customers === null}
              value={target}
              onChange={(_, value) => setTarget(value)}
              getOptionLabel={(o) => o.name || ''}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              renderOption={(props, option) => {
                const { key, ...rest } = props;
                return (
                  <li key={key} {...rest} style={{ paddingLeft: 12 + (option.depth || 0) * 20 }}>
                    {option.name}
                    {option.email ? (
                      <Typography
                        component="span"
                        variant="caption"
                        color="textSecondary"
                        sx={{ ml: 1 }}
                      >
                        {option.email}
                      </Typography>
                    ) : null}
                  </li>
                );
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Transfer to account"
                  placeholder="Search customer or dealer"
                  autoFocus
                />
              )}
            />
            <Typography variant="caption" color="textSecondary" component="div" sx={{ mt: 1 }}>
              The vehicles are taken off their old customer and given to the chosen account. The
              dealers above it keep seeing them. Choose My account to take them back into stock.
            </Typography>
          </>
        ) : (
          <Alert severity="success">
            {result} vehicle(s) transferred to {target?.name}.
          </Alert>
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {result == null ? 'Cancel' : 'Close'}
        </Button>
        {result == null && (
          <Button
            variant="contained"
            onClick={submit}
            disabled={!target || busy || !deviceIds.length}
          >
            {busy ? 'Transferring…' : 'Transfer'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default TransferDialog;
