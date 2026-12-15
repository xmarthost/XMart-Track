import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Autocomplete, Box, Chip, InputAdornment, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import GroupsIcon from '@mui/icons-material/GroupsOutlined';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCarOutlined';
import { ALL_CUSTOMERS, useCustomerScope } from '../common/components/xmart/AppHeader';
import { devicesActions, sessionActions } from '../store';

const digitsOf = (value) => String(value || '').replace(/\D/g, '');

// One search box for the top bar: vehicles (name, plate, IMEI, SIM) and, for dealers and admins,
// customers. Choosing a vehicle shows it on the live map; choosing a customer shows only that
// customer's vehicles (the chip in the box shows whose vehicles are shown, ✕ goes back to own).
const UnifiedSearch = ({ manager }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const devices = useSelector((state) => state.devices.items);
  const {
    customer,
    load,
    selectCustomer,
    onlineOf,
    options: customerOptions,
    fleet,
  } = useCustomerScope(manager);
  const [input, setInput] = useState('');

  const vehicles = useMemo(() => {
    const all = { ...Object.fromEntries((fleet?.devices || []).map((d) => [d.id, d])), ...devices };
    return Object.values(all)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map((d) => ({ kind: 'Vehicles', key: `v${d.id}`, device: d }));
  }, [devices, fleet]);

  const customers = useMemo(
    () =>
      manager
        ? customerOptions.map((c) => ({ kind: 'Customers', key: `c${c.id}`, customer: c }))
        : [],
    [manager, customerOptions],
  );

  const filterOptions = (items, { inputValue }) => {
    const q = inputValue.trim().toLowerCase();
    const qd = digitsOf(q).replace(/^92/, '').replace(/^0/, '');
    const matchCustomer = ({ customer: c }) =>
      !q ||
      `${c.name} ${c.email || ''} ${c.phone || ''}`.toLowerCase().includes(q) ||
      (qd.length >= 3 && digitsOf(c.phone).includes(qd));
    const matchVehicle = ({ device: d }) =>
      [d.name, d.uniqueId, d.phone, d.contact, d.model].some(
        (s) => s && String(s).toLowerCase().includes(q),
      );
    const foundCustomers = items
      .filter((o) => o.customer && matchCustomer(o))
      .slice(0, q ? 30 : 60);
    const foundVehicles = items
      .filter((o) => o.device && (q ? matchVehicle(o) : !manager))
      .slice(0, q ? 50 : 30);
    return [...foundCustomers, ...foundVehicles];
  };

  const choose = (option) => {
    if (!option) return;
    if (option.customer) {
      selectCustomer(option.customer);
      return;
    }
    const { device } = option;
    if (!devices[device.id]) {
      // a customer's vehicle that is not on this account: shown for this view (like the portal)
      dispatch(devicesActions.addPortal(device));
      const position = fleet?.positions?.find((p) => p.deviceId === device.id);
      if (position) dispatch(sessionActions.updatePositions([position]));
    }
    dispatch(devicesActions.selectId(device.id));
    navigate('/');
  };

  return (
    <Autocomplete
      size="small"
      fullWidth
      options={[...customers, ...vehicles]}
      groupBy={(option) => option.kind}
      value={null}
      inputValue={input}
      onInputChange={(_, value, reason) => reason !== 'reset' && setInput(value)}
      blurOnSelect
      clearOnBlur
      onOpen={() => manager && load()}
      getOptionLabel={(option) => option.customer?.name || option.device?.name || ''}
      getOptionKey={(option) => option.key}
      filterOptions={filterOptions}
      noOptionsText={manager ? 'No vehicle or customer found' : 'No vehicle found'}
      slotProps={{ popper: { sx: { minWidth: 380 }, placement: 'bottom-start' } }}
      renderOption={({ key, ...props }, option) => (
        <li key={key} {...props}>
          {option.customer ? (
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0 }}>
              <GroupsIcon fontSize="small" color="primary" />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="body2"
                  fontWeight={option.customer.id === ALL_CUSTOMERS ? 700 : 500}
                  noWrap
                >
                  {option.customer.name}
                  <Typography component="span" variant="body2" color="textSecondary">
                    {` (${onlineOf(option.customer.deviceIds || [])}/${(option.customer.deviceIds || []).length})`}
                  </Typography>
                </Typography>
                {option.customer.id !== ALL_CUSTOMERS && (
                  <Typography variant="caption" color="textSecondary" noWrap component="div">
                    {[option.customer.email, option.customer.phone].filter(Boolean).join(' • ')}
                  </Typography>
                )}
              </Box>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', minWidth: 0 }}>
              <DirectionsCarIcon fontSize="small" color="action" />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap>
                  {option.device.name}
                </Typography>
                <Typography variant="caption" color="textSecondary" noWrap component="div">
                  {option.device.uniqueId}
                  {option.device.phone ? ` • ${option.device.phone}` : ''}
                </Typography>
              </Box>
            </Box>
          )}
        </li>
      )}
      onChange={(_, value) => {
        choose(value);
        setInput('');
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          placeholder={
            manager ? 'Search vehicle, IMEI or customer...' : 'Search vehicle, IMEI or SIM...'
          }
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps?.input,
              startAdornment: (
                <>
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                  {customer && (
                    <Chip
                      size="small"
                      color="primary"
                      icon={<GroupsIcon />}
                      label={customer.name}
                      onDelete={() => selectCustomer(null)}
                      sx={{ maxWidth: 170, mr: 0.5 }}
                    />
                  )}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
};

export default UnifiedSearch;
