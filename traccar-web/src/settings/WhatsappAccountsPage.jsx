import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import RefreshIcon from '@mui/icons-material/Refresh';
import SendIcon from '@mui/icons-material/Send';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import PasswordField from '../common/components/PasswordField';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAdministrator } from '../common/util/permissions';

const API = '/api/xmart/whatsapp';

const EVENT_LABELS = {
  ignitionOn: '🟢 Engine started',
  ignitionOff: '🔴 Engine stopped',
  deviceOverspeed: '⚠️ Overspeed',
  geofenceEnter: '📥 Entered an area',
  geofenceExit: '📤 Left an area',
  alarm: '🚨 Alarms (SOS, power cut, vibration, camera...)',
  deviceOffline: '📴 Tracker offline',
  deviceOnline: '📶 Tracker back online',
  deviceMoving: '🚗 Vehicle moving',
  deviceStopped: '🅿️ Vehicle stopped',
};

const STATUS_COLORS = {
  APPROVED: 'success',
  PENDING: 'warning',
  IN_APPEAL: 'warning',
  REJECTED: 'error',
  PAUSED: 'error',
  DISABLED: 'error',
  ERROR: 'error',
  NOT_SUBMITTED: 'default',
};

const LOG_COLORS = {
  read: 'success',
  delivered: 'success',
  sent: 'info',
  queued: 'default',
  sending: 'default',
  failed: 'error',
};

const SECRET_FIELDS = {
  senderSecret: 'XMart Sender API secret',
  chatwootToken: 'Chatwoot access token (agent user, inbox only)',
  webhookSecret: 'Chatwoot webhook secret',
  metaToken: 'Meta system user token',
};

const readJson = async (url, init) => (await fetchOrThrow(url, init)).json();

const post = (url, body) =>
  readJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

// A secret: shown only as "saved" with a Replace button; the value is never sent back by the server.
const SecretField = ({ name, label, saved, value, onChange }) => {
  const [replacing, setReplacing] = useState(false);
  if (saved && !replacing && !value) {
    return (
      <Stack direction="row" spacing={1} alignItems="center">
        <TextField label={label} value="•••••••• saved" disabled fullWidth size="small" />
        <Button size="small" onClick={() => setReplacing(true)}>
          Replace
        </Button>
      </Stack>
    );
  }
  return (
    <PasswordField
      label={label}
      value={value || ''}
      onChange={(e) => onChange(name, e.target.value)}
      fullWidth
      size="small"
      autoComplete="new-password"
      helperText={
        saved
          ? 'Leave empty to keep the saved one'
          : 'Typed here only; stored encrypted on the server'
      }
    />
  );
};

const WhatsappAccountsPage = () => {
  const admin = useAdministrator();
  const [accounts, setAccounts] = useState([]);
  const [ownerId, setOwnerId] = useState(0);
  const [data, setData] = useState(null);
  const [settings, setSettings] = useState({});
  const [secrets, setSecrets] = useState({});
  const [events, setEvents] = useState({});
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [testNumber, setTestNumber] = useState('');

  const loadAccounts = useCallback(async () => {
    setAccounts(await readJson(`${API}/accounts`));
  }, []);

  const load = useCallback(async (id) => {
    const result = await readJson(`${API}/account/${id}`);
    setData(result);
    setSettings(result.settings);
    setEvents(result.events);
    setSecrets({});
    setLog(await readJson(`${API}/account/${id}/log`));
  }, []);

  useEffect(() => {
    if (admin) {
      loadAccounts().catch((e) => setNotice({ ok: false, message: e.message }));
    }
  }, [admin, loadAccounts]);

  useEffect(() => {
    if (admin) {
      setNotice(null);
      load(ownerId).catch((e) => setNotice({ ok: false, message: e.message }));
    }
  }, [admin, ownerId, load]);

  const run = async (name, action) => {
    setBusy(name);
    setNotice(null);
    try {
      const result = await action();
      if (result && typeof result.ok === 'boolean') {
        setNotice(result);
      }
    } catch (e) {
      setNotice({ ok: false, message: e.message });
    } finally {
      setBusy('');
    }
  };

  const setField = (name, value) => setSettings((current) => ({ ...current, [name]: value }));
  const setSecret = (name, value) => setSecrets((current) => ({ ...current, [name]: value }));

  const save = () =>
    run('save', async () => {
      const filled = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v && v.trim()));
      await fetchOrThrow(`${API}/account/${ownerId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: { ...settings, ...filled }, events }),
      });
      await load(ownerId);
      await loadAccounts();
      return { ok: true, message: 'Saved' };
    });

  const removeSetup = () =>
    run('remove', async () => {
      await fetchOrThrow(`${API}/account/${ownerId}`, { method: 'DELETE' });
      await load(ownerId);
      await loadAccounts();
      return { ok: true, message: 'Removed: this dealer follows the main account rules again' };
    });

  const action = (name, path, body) =>
    run(name, async () => {
      const result = await post(`${API}/account/${ownerId}/${path}`, body);
      await load(ownerId);
      if (result.results) {
        const failed = result.results.filter((r) => r.status === 'ERROR');
        return {
          ok: failed.length === 0,
          message: failed.length
            ? `Some templates were refused: ${failed.map((r) => `${r.name}: ${r.detail}`).join(' | ')}`
            : `${result.results.filter((r) => r.detail === 'submitted').length} templates sent to Meta for approval`,
        };
      }
      return result;
    });

  if (!admin) {
    return (
      <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'xmWhatsappAccounts']}>
        <Box sx={{ p: 2 }}>
          <Alert severity="warning">Only the administrator can open WhatsApp accounts.</Alert>
        </Box>
      </PageLayout>
    );
  }

  const current = accounts.find((a) => a.ownerId === ownerId);
  const provider = settings.provider || (ownerId === 0 ? 'sender' : 'off');
  const saved = data?.saved || [];
  const webhookUrl = data ? `${window.location.origin}${data.webhookPath}` : '';
  const savedProvider = data?.settings?.provider;

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'xmWhatsappAccounts']}>
      <Box sx={{ p: 2, maxWidth: 1100 }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
          <WhatsAppIcon sx={{ color: '#25D366' }} />
          <Typography variant="h6">WhatsApp accounts</Typography>
        </Stack>
        <Alert severity="info" sx={{ mb: 2 }}>
          Each dealer can send their customers&apos; alerts from their own WhatsApp. Our official
          WhatsApp is used only for our own customers (not under a dealer), so switching it on never
          starts messages for the dealers&apos; customers. A dealer with no setup here keeps XMart
          Sender as before (if allowed below).
        </Alert>

        <FormControl size="small" sx={{ minWidth: 320, mb: 2 }}>
          <InputLabel>Account</InputLabel>
          <Select label="Account" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            {accounts.map((a) => (
              <MenuItem key={a.ownerId} value={a.ownerId}>
                {a.name}
                {a.ownerId !== 0 && (a.configured ? ` · ${a.provider}` : ' · not set up')}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {notice && (
          <Alert
            severity={notice.ok ? 'success' : 'error'}
            sx={{ mb: 2 }}
            onClose={() => setNotice(null)}
          >
            {notice.message}
          </Alert>
        )}

        {!data ? (
          <CircularProgress />
        ) : (
          <Stack spacing={2}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="subtitle1" gutterBottom>
                  How {current?.name || 'this account'}&apos;s customers get WhatsApp alerts
                </Typography>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={provider}
                  onChange={(e, value) => value && setField('provider', value)}
                >
                  <ToggleButton value="sender">XMart Sender (QR scan)</ToggleButton>
                  <ToggleButton value="official">Official WhatsApp API (Meta)</ToggleButton>
                  <ToggleButton value="off">Off</ToggleButton>
                </ToggleButtonGroup>
                {ownerId !== 0 && !data.configured && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Nothing changes for this dealer until you press Save.
                  </Typography>
                )}
                {ownerId === 0 && (
                  <FormControlLabel
                    sx={{ mt: 1, display: 'block' }}
                    control={
                      <Switch
                        checked={settings.dealersUseSender !== 'false'}
                        onChange={(e) =>
                          setField('dealersUseSender', e.target.checked ? 'true' : 'false')
                        }
                      />
                    }
                    label="Dealers without their own WhatsApp keep using our XMart Sender (as today)"
                  />
                )}
              </CardContent>
            </Card>

            {provider === 'sender' && (
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="subtitle1" gutterBottom>
                    XMart Sender
                  </Typography>
                  {ownerId === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      The main XMart Sender account is set in Settings → API &amp; Integrations
                      (unchanged).
                    </Typography>
                  ) : (
                    <Stack spacing={2}>
                      <Typography variant="body2" color="text.secondary">
                        The dealer scans their WhatsApp at xmartsender.com and gives the account id
                        and secret. Leave empty to use our main XMart Sender.
                      </Typography>
                      <TextField
                        label="XMart Sender account id (dealer's WhatsApp)"
                        size="small"
                        value={settings.senderAccount || ''}
                        onChange={(e) => setField('senderAccount', e.target.value)}
                      />
                      <SecretField
                        name="senderSecret"
                        label={SECRET_FIELDS.senderSecret}
                        saved={saved.includes('senderSecret')}
                        value={secrets.senderSecret}
                        onChange={setSecret}
                      />
                      <TextField
                        label="XMart Sender address (empty = https://xmartsender.com/api/send/whatsapp)"
                        size="small"
                        value={settings.senderUrl || ''}
                        onChange={(e) => setField('senderUrl', e.target.value)}
                      />
                    </Stack>
                  )}
                </CardContent>
              </Card>
            )}

            {provider === 'official' && (
              <>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" gutterBottom>
                      Chatwoot (messages go out through its WhatsApp inbox)
                    </Typography>
                    <Stack spacing={2}>
                      <TextField
                        label="Chatwoot address"
                        placeholder="https://chat.example.com"
                        size="small"
                        value={settings.chatwootUrl || ''}
                        onChange={(e) => setField('chatwootUrl', e.target.value)}
                      />
                      <Stack direction="row" spacing={2}>
                        <TextField
                          label="Account id"
                          size="small"
                          value={settings.chatwootAccount || ''}
                          onChange={(e) => setField('chatwootAccount', e.target.value)}
                        />
                        <TextField
                          label="Inbox id"
                          size="small"
                          value={settings.chatwootInbox || ''}
                          onChange={(e) => setField('chatwootInbox', e.target.value)}
                        />
                      </Stack>
                      <SecretField
                        name="chatwootToken"
                        label={SECRET_FIELDS.chatwootToken}
                        saved={saved.includes('chatwootToken')}
                        value={secrets.chatwootToken}
                        onChange={setSecret}
                      />
                      <SecretField
                        name="webhookSecret"
                        label={SECRET_FIELDS.webhookSecret}
                        saved={saved.includes('webhookSecret')}
                        value={secrets.webhookSecret}
                        onChange={setSecret}
                      />
                      <Stack direction="row" spacing={1} alignItems="center">
                        <TextField
                          label="Webhook URL to paste in Chatwoot (events: message created, message updated)"
                          size="small"
                          value={webhookUrl}
                          fullWidth
                          slotProps={{ input: { readOnly: true } }}
                        />
                        <Tooltip title="Copy">
                          <Button onClick={() => navigator.clipboard?.writeText(webhookUrl)}>
                            <ContentCopyIcon fontSize="small" />
                          </Button>
                        </Tooltip>
                      </Stack>
                      <Box>
                        <Button
                          variant="outlined"
                          disabled={!!busy || savedProvider !== 'official'}
                          onClick={() => action('chatwoot', 'test-chatwoot')}
                        >
                          {busy === 'chatwoot' ? <CircularProgress size={18} /> : 'Test Chatwoot'}
                        </Button>
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>

                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" gutterBottom>
                      Meta (templates and number check)
                    </Typography>
                    <Stack spacing={2}>
                      <Stack direction="row" spacing={2}>
                        <TextField
                          label="WhatsApp Business Account id (WABA)"
                          size="small"
                          fullWidth
                          value={settings.wabaId || ''}
                          onChange={(e) => setField('wabaId', e.target.value)}
                        />
                        <TextField
                          label="Phone number id"
                          size="small"
                          fullWidth
                          value={settings.phoneId || ''}
                          onChange={(e) => setField('phoneId', e.target.value)}
                        />
                      </Stack>
                      <SecretField
                        name="metaToken"
                        label={SECRET_FIELDS.metaToken}
                        saved={saved.includes('metaToken')}
                        value={secrets.metaToken}
                        onChange={setSecret}
                      />
                      <Stack direction="row" spacing={2}>
                        <FormControl size="small" sx={{ minWidth: 200 }}>
                          <InputLabel>Message language</InputLabel>
                          <Select
                            label="Message language"
                            value={settings.language || 'ur'}
                            onChange={(e) => setField('language', e.target.value)}
                          >
                            <MenuItem value="ur">Urdu</MenuItem>
                            <MenuItem value="en">English</MenuItem>
                          </Select>
                        </FormControl>
                        <TextField
                          label="Brand name (message footer)"
                          size="small"
                          value={settings.brand || ''}
                          placeholder="XMart Track"
                          onChange={(e) => setField('brand', e.target.value)}
                        />
                        <TextField
                          label="Country code"
                          size="small"
                          value={settings.countryCode || ''}
                          placeholder="92"
                          onChange={(e) => setField('countryCode', e.target.value)}
                        />
                        <TextField
                          label="Graph API version"
                          size="small"
                          value={settings.graphVersion || ''}
                          placeholder="v23.0"
                          onChange={(e) => setField('graphVersion', e.target.value)}
                        />
                      </Stack>
                      <Box>
                        <Button
                          variant="outlined"
                          disabled={!!busy || savedProvider !== 'official'}
                          onClick={() => action('meta', 'test-meta')}
                        >
                          {busy === 'meta' ? <CircularProgress size={18} /> : 'Test Meta'}
                        </Button>
                      </Box>
                    </Stack>
                  </CardContent>
                </Card>
              </>
            )}

            {provider === 'official' && (
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="subtitle1" gutterBottom>
                    Which alerts go on WhatsApp
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
                    {Object.keys(events).map((key) => (
                      <FormControlLabel
                        key={key}
                        control={
                          <Switch
                            checked={!!events[key]}
                            onChange={(e) => setEvents((c) => ({ ...c, [key]: e.target.checked }))}
                          />
                        }
                        label={EVENT_LABELS[key] || key}
                      />
                    ))}
                  </Box>
                  <TextField
                    sx={{ mt: 2 }}
                    label="Same alert for the same vehicle at most every (minutes, 0 = no limit)"
                    size="small"
                    fullWidth
                    value={settings.minGap || ''}
                    onChange={(e) => setField('minGap', e.target.value)}
                  />
                </CardContent>
              </Card>
            )}

            <Stack direction="row" spacing={2}>
              <Button variant="contained" onClick={save} disabled={!!busy}>
                {busy === 'save' ? <CircularProgress size={18} color="inherit" /> : 'Save'}
              </Button>
              {ownerId !== 0 && data.configured && (
                <Button color="error" onClick={removeSetup} disabled={!!busy}>
                  Remove this dealer&apos;s setup
                </Button>
              )}
            </Stack>

            {savedProvider === 'official' && (
              <Card variant="outlined">
                <CardContent>
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    sx={{ mb: 1 }}
                    flexWrap="wrap"
                    useFlexGap
                  >
                    <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
                      Message templates (Meta must approve them before they can be sent)
                    </Typography>
                    <Button
                      variant="contained"
                      startIcon={<SendIcon />}
                      sx={{ whiteSpace: 'nowrap' }}
                      disabled={!!busy}
                      onClick={() => action('submit', 'templates/submit')}
                    >
                      {busy === 'submit' ? (
                        <CircularProgress size={18} color="inherit" />
                      ) : (
                        'Submit to Meta'
                      )}
                    </Button>
                    <Button
                      startIcon={<RefreshIcon />}
                      sx={{ whiteSpace: 'nowrap' }}
                      disabled={!!busy}
                      onClick={() => action('sync', 'templates/sync')}
                    >
                      {busy === 'sync' ? <CircularProgress size={18} /> : 'Refresh status'}
                    </Button>
                  </Stack>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Template</TableCell>
                        <TableCell>Message</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.templates.map((item) => (
                        <TableRow key={item.name}>
                          <TableCell sx={{ verticalAlign: 'top', minWidth: 160 }}>
                            <Typography variant="body2">{item.label}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {item.name} · {item.language}
                            </Typography>
                          </TableCell>
                          <TableCell
                            sx={{
                              whiteSpace: 'pre-wrap',
                              fontSize: 13,
                              direction: item.language === 'ur' ? 'rtl' : 'ltr',
                            }}
                          >
                            {item.text}
                          </TableCell>
                          <TableCell sx={{ verticalAlign: 'top' }}>
                            <Chip
                              size="small"
                              label={item.status.replace('_', ' ').toLowerCase()}
                              color={STATUS_COLORS[item.status] || 'default'}
                            />
                            {item.reason && (
                              <Typography variant="caption" color="error" display="block">
                                {item.reason}
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <Divider sx={{ my: 2 }} />
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      label="Send a test to (e.g. 923001234567)"
                      size="small"
                      value={testNumber}
                      onChange={(e) => setTestNumber(e.target.value)}
                    />
                    <Button
                      variant="outlined"
                      disabled={!!busy || !testNumber}
                      onClick={() => action('test', 'send-test', { number: testNumber })}
                    >
                      {busy === 'test' ? <CircularProgress size={18} /> : 'Send test'}
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            )}

            {log.length > 0 && (
              <Card variant="outlined">
                <CardContent>
                  <Stack direction="row" alignItems="center">
                    <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
                      Sent messages (latest first)
                    </Typography>
                    <Button startIcon={<RefreshIcon />} onClick={() => load(ownerId)}>
                      Reload
                    </Button>
                  </Stack>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Time</TableCell>
                        <TableCell>To</TableCell>
                        <TableCell>Alert</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {log.slice(0, 100).map((entry) => (
                        <TableRow key={entry.ref}>
                          <TableCell>{new Date(entry.time).toLocaleString()}</TableCell>
                          <TableCell>{entry.to}</TableCell>
                          <TableCell>{EVENT_LABELS[entry.event] || entry.template}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={entry.status}
                              color={LOG_COLORS[entry.status] || 'default'}
                            />
                            {entry.error && (
                              <Typography variant="caption" color="error" display="block">
                                {entry.error}
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </Stack>
        )}
      </Box>
    </PageLayout>
  );
};

export default WhatsappAccountsPage;
