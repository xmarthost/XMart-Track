import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import StorageIcon from '@mui/icons-material/Storage';
import fetchOrThrow from '../../common/util/fetchOrThrow';

// Where saved dash cam recordings go (the tracking server keeps none): Storage Box (SFTP, port 23),
// cPanel FTP (port 21) or cPanel SSH (SFTP, the SSH port). The password stays on the server.
const KINDS = [
  { value: 'off', label: 'Off (keep recordings on this server)' },
  { value: 'storagebox', label: 'Storage Box (SFTP, port 23)', type: 'sftp', port: 23 },
  { value: 'cpanel-ftp', label: 'cPanel FTP (port 21)', type: 'ftp', port: 21 },
  {
    value: 'cpanel-ssh',
    label: 'cPanel SSH / SFTP (port 22 or your SSH port)',
    type: 'sftp',
    port: 22,
  },
];

const kindOf = (settings) => {
  if (!settings || settings.type === 'off' || !settings.type) return 'off';
  if (settings.type === 'ftp') return 'cpanel-ftp';
  return Number(settings.port) === 23 ? 'storagebox' : 'cpanel-ssh';
};

const RecordingStorageCard = () => {
  const [values, setValues] = useState(null);
  const [kind, setKind] = useState('off');
  const [password, setPassword] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchOrThrow('api/stream/storage')
      .then((r) => r.json())
      .then((data) => {
        setValues(data);
        setKind(kindOf(data));
      })
      .catch(() => setValues(null));
  }, []);

  if (!values) return null;

  const body = () => {
    const chosen = KINDS.find((k) => k.value === kind);
    return {
      type: chosen.type || 'off',
      host: values.host || '',
      port: Number(values.port) || chosen.port || 0,
      username: values.username || '',
      password,
      folder: values.folder || 'xmart-recordings',
      retentionDays: Number(values.retentionDays) || 0,
      autoSave: Boolean(values.autoSave),
    };
  };
  const set = (key) => (e) => setValues({ ...values, [key]: e.target.value });

  const run = async (path, method) => {
    setBusy(true);
    setResult(null);
    try {
      const response = await fetchOrThrow(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body()),
      });
      if (method === 'POST') {
        const data = await response.json();
        setResult(
          data.ok
            ? { severity: 'success', text: `Connected, folder written and read (${data.ms} ms).` }
            : { severity: 'error', text: `Not working: ${data.error}` },
        );
      } else {
        setResult({ severity: 'success', text: 'Saved.' });
        setPassword('');
        setValues({ ...values, hasPassword: values.hasPassword || Boolean(password) });
      }
    } catch (error) {
      setResult({ severity: 'error', text: String(error.message || error) });
    } finally {
      setBusy(false);
    }
  };

  const on = kind !== 'off';
  return (
    <Card variant="outlined">
      <CardHeader avatar={<StorageIcon />} title="Recording storage (dash cam videos)" />
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="body2" color="textSecondary">
          Saved dash cam recordings go to your own storage, not to this server&apos;s disk. They are
          saved as MP4 that starts playing at once, and the app and the website play them straight
          from there.
        </Typography>
        <TextField
          select
          label="Storage"
          value={kind}
          onChange={(e) => {
            const next = KINDS.find((k) => k.value === e.target.value);
            setKind(next.value);
            if (next.port) setValues({ ...values, port: next.port });
          }}
        >
          {KINDS.map((k) => (
            <MenuItem key={k.value} value={k.value}>
              {k.label}
            </MenuItem>
          ))}
        </TextField>
        {on && (
          <>
            <TextField
              label="Host name"
              value={values.host || ''}
              onChange={set('host')}
              placeholder={
                kind === 'storagebox' ? 'u123456.your-storagebox.de' : 'ftp.yourdomain.com'
              }
            />
            <TextField label="Port" value={values.port || ''} onChange={set('port')} />
            <TextField label="User name" value={values.username || ''} onChange={set('username')} />
            <TextField
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              helperText={values.hasPassword ? 'Saved. Leave empty to keep it.' : ' '}
              autoComplete="new-password"
            />
            <TextField
              label="Folder"
              value={values.folder || ''}
              onChange={set('folder')}
              helperText="Made if it does not exist, e.g. xmart-recordings"
            />
            <TextField
              label="Delete recordings after (days, 0 = keep)"
              value={values.retentionDays ?? 30}
              onChange={set('retentionDays')}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={Boolean(values.autoSave)}
                  onChange={(e) => setValues({ ...values, autoSave: e.target.checked })}
                />
              }
              label="Save every playback watched from the camera's memory card"
            />
            <Typography variant="caption" color="textSecondary">
              The Record button on the video screen also saves here. Storage Box: SFTP on port 23
              (switch on SSH support for the Storage Box in its settings). cPanel: an FTP account
              (port 21) or SSH (port 22).
            </Typography>
          </>
        )}
        {result && <Alert severity={result.severity}>{result.text}</Alert>}
        <div style={{ display: 'flex', gap: 8 }}>
          {on && (
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() => run('api/stream/storage/test', 'POST')}
            >
              Test connection
            </Button>
          )}
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => run('api/stream/storage', 'PUT')}
          >
            Save storage
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default RecordingStorageCard;
