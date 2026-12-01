import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { useCatch } from '../../../reactHelper';
import fetchOrThrow from '../../util/fetchOrThrow';
import { useAdministrator } from '../../util/permissions';

// One customer form for the whole website (dealer portal and Settings → Customers), like the
// WhatGPS / Tracksolid form: account (name, login, password twice, superior, type, status) and other
// information (contact, phone, email, address, remarks). New accounts show the username and password
// to copy or send by WhatsApp. accountId set = edit that account (password empty = keep it).

export const makePassword = () => {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const random = new Uint32Array(8);
  crypto.getRandomValues(random);
  return Array.from(random, (n) => chars[n % chars.length]).join('');
};

const loginText = ({ name, login, password }) =>
  [
    `XMart Track login for ${name}`,
    `Website: ${window.location.origin}`,
    `Username: ${login}`,
    `Password: ${password}`,
    'App: search "XMart Track" or ask your dealer for the app link.',
  ].join('\n');

const INFO = {
  contact: 'xm.contact',
  realEmail: 'xm.email',
  address: 'xm.address',
  remarks: 'xm.remarks',
};

const blank = {
  name: '',
  email: '',
  password: '',
  confirm: '',
  superior: 0,
  type: 'customer',
  enabled: true,
  contact: '',
  phone: '',
  realEmail: '',
  address: '',
  remarks: '',
};

const form = { display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 8 };

const CustomerDialog = ({ open, onClose, onSaved, accountId = null }) => {
  const admin = useAdministrator();
  const navigate = useNavigate();
  const me = useSelector((state) => state.session.user);
  const [values, setValues] = useState(blank);
  const [account, setAccount] = useState(null); // the stored account when editing
  const [dealers, setDealers] = useState([]);
  const [show, setShow] = useState(false);
  const [created, setCreated] = useState(null);
  const [copied, setCopied] = useState(null);
  const editing = Boolean(accountId);

  useEffect(() => {
    if (!open) return;
    setCreated(null);
    setShow(false);
    if (editing) {
      fetchOrThrow(`api/users/${accountId}`)
        .then((r) => r.json())
        .then((user) => {
          setAccount(user);
          const attributes = user.attributes || {};
          setValues({
            ...blank,
            name: user.name || '',
            email: user.email || '',
            phone: user.phone || '',
            enabled: !user.disabled,
            type: (user.userLimit || 0) !== 0 ? 'dealer' : 'customer',
            ...Object.fromEntries(
              Object.entries(INFO).map(([key, attr]) => [key, attributes[attr] || '']),
            ),
          });
        })
        .catch(() => setAccount(null));
    } else {
      setAccount(null);
      setValues(blank);
    }
    if (admin) {
      fetchOrThrow('api/xmart/dealer')
        .then((r) => r.json())
        .then((data) => setDealers((data.customers || []).filter((c) => c.dealer)))
        .catch(() => setDealers([]));
    }
  }, [open, accountId, editing, admin]);

  const mismatch = values.confirm && values.password !== values.confirm;
  const passwordNeeded = !editing || values.password.length > 0;
  const valid =
    values.name.trim() &&
    values.email.trim() &&
    (!passwordNeeded || (values.password.length >= 6 && values.password === values.confirm)) &&
    (!editing || account);

  const save = useCatch(async () => {
    const attributes = { ...(account?.attributes || {}) };
    Object.entries(INFO).forEach(([key, attr]) => {
      if (values[key].trim()) attributes[attr] = values[key].trim();
      else delete attributes[attr];
    });
    const dealer = values.type === 'dealer';
    const body = {
      ...(account || { deviceLimit: 0 }),
      name: values.name.trim(),
      email: values.email.trim().toLowerCase(),
      phone: values.phone.trim() || null,
      disabled: !values.enabled,
      attributes,
    };
    if (admin || !editing) {
      body.userLimit = dealer ? account?.userLimit || 100 : 0;
      if (dealer) body.deviceLimit = -1;
    }
    if (values.password) body.password = values.password;
    if (!editing) body.expirationTime = null; // accounts never expire; each vehicle has its expiry
    const response = await fetchOrThrow(editing ? `api/users/${accountId}` : 'api/users', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const user = await response.json();
    if (!editing && admin && values.superior) {
      await fetchOrThrow('api/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: Number(values.superior), managedUserId: user.id }),
      });
    }
    onSaved?.(user);
    if (editing && !values.password) {
      onClose();
    } else {
      setCreated({ name: user.name, login: user.email, password: values.password, editing });
    }
  });

  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });
  const close = () => {
    setValues(blank);
    setCreated(null);
    setShow(false);
    onClose();
  };
  const copy = async (what, text) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1800);
  };

  if (created) {
    return (
      <Dialog open={open} onClose={close} fullWidth maxWidth="xs">
        <DialogTitle>{created.editing ? 'New password saved' : 'Account created'}</DialogTitle>
        <DialogContent>
          <div style={form}>
            <Alert severity="success">{`Send these details to ${created.name}.`}</Alert>
            {[
              ['login', 'Username', created.login],
              ['password', 'Password', created.password],
            ].map(([key, label, value]) => (
              <TextField
                key={key}
                label={label}
                value={value}
                slotProps={{
                  input: {
                    readOnly: true,
                    endAdornment: (
                      <InputAdornment position="end">
                        <Button size="small" onClick={() => copy(key, value)}>
                          {copied === key ? 'Copied' : 'Copy'}
                        </Button>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            ))}
            <Button variant="outlined" onClick={() => copy('all', loginText(created))}>
              {copied === 'all' ? 'Copied' : 'Copy username & password'}
            </Button>
            <Button
              variant="contained"
              color="success"
              href={`https://wa.me/?text=${encodeURIComponent(loginText(created))}`}
              target="_blank"
              rel="noreferrer"
            >
              Send by WhatsApp
            </Button>
          </div>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Done</Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle>{editing ? `Edit customer – ${values.name}` : 'Add customer'}</DialogTitle>
      <DialogContent>
        <div style={form}>
          <Typography variant="subtitle2" color="textSecondary">
            Account (fields with * are required)
          </Typography>
          <TextField label="Customer name *" value={values.name} onChange={set('name')} autoFocus />
          <TextField
            label="Login account * (username, phone or email)"
            value={values.email}
            onChange={set('email')}
            helperText="The customer signs in to the app and the website with this"
          />
          <TextField
            label={editing ? 'New password (leave empty to keep)' : 'Password *'}
            type={show ? 'text' : 'password'}
            value={values.password}
            onChange={set('password')}
            helperText="At least 6 characters"
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <Button
                      size="small"
                      onClick={() => {
                        const generated = makePassword();
                        setValues({ ...values, password: generated, confirm: generated });
                        setShow(true);
                      }}
                    >
                      Generate
                    </Button>
                    <Button size="small" onClick={() => setShow(!show)}>
                      {show ? 'Hide' : 'Show'}
                    </Button>
                  </InputAdornment>
                ),
              },
            }}
          />
          {passwordNeeded && (
            <TextField
              label="Confirm password *"
              type={show ? 'text' : 'password'}
              value={values.confirm}
              onChange={set('confirm')}
              error={Boolean(mismatch)}
              helperText={mismatch ? 'The two passwords are not the same' : ' '}
            />
          )}
          {admin && !editing && (
            <TextField select label="Superior *" value={values.superior} onChange={set('superior')}>
              <MenuItem value={0}>{me?.name || 'Me'}</MenuItem>
              {dealers.map((d) => (
                <MenuItem key={d.id} value={d.id}>
                  {d.name}
                </MenuItem>
              ))}
            </TextField>
          )}
          {admin && (
            <TextField select label="Customer type *" value={values.type} onChange={set('type')}>
              <MenuItem value="customer">Common user</MenuItem>
              <MenuItem value="dealer">Dealer (can create customers)</MenuItem>
            </TextField>
          )}
          <TextField
            select
            label="Status *"
            value={values.enabled ? 'on' : 'off'}
            onChange={(e) => setValues({ ...values, enabled: e.target.value === 'on' })}
          >
            <MenuItem value="on">Enable</MenuItem>
            <MenuItem value="off">Disable</MenuItem>
          </TextField>
          <Typography variant="subtitle2" color="textSecondary" sx={{ mt: 1 }}>
            Other information
          </Typography>
          <TextField label="Contact" value={values.contact} onChange={set('contact')} />
          <TextField label="Tel / Mob" value={values.phone} onChange={set('phone')} />
          <TextField label="Email" value={values.realEmail} onChange={set('realEmail')} />
          <TextField label="Address" value={values.address} onChange={set('address')} />
          <TextField
            label="Remarks"
            value={values.remarks}
            onChange={(e) => setValues({ ...values, remarks: e.target.value.slice(0, 150) })}
            multiline
            minRows={2}
            helperText={`${values.remarks.length}/150`}
          />
          <Typography variant="caption" color="textSecondary">
            The account never expires. Expiry is set on each vehicle. Rights (what the customer can
            see and do) are in the dealer portal → Customers → Rights.
          </Typography>
        </div>
      </DialogContent>
      <DialogActions>
        {admin && editing && (
          <Button sx={{ mr: 'auto' }} onClick={() => navigate(`/settings/user/${accountId}`)}>
            Advanced settings
          </Button>
        )}
        <Button onClick={close}>Cancel</Button>
        <Button variant="contained" disabled={!valid} onClick={save}>
          {editing ? 'Save' : 'Create'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CustomerDialog;
