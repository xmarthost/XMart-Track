import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Chip,
  Container,
  FormControl,
  FormControlLabel,
  InputLabel,
  Link,
  MenuItem,
  Select,
  Switch,
  Snackbar,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { makeStyles } from 'tss-react/mui';
import MapIcon from '@mui/icons-material/Map';
import KeyIcon from '@mui/icons-material/VpnKey';
import PaletteIcon from '@mui/icons-material/Palette';
import StraightenIcon from '@mui/icons-material/Straighten';
import DnsIcon from '@mui/icons-material/Dns';
import SmsIcon from '@mui/icons-material/Sms';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import RouterIcon from '@mui/icons-material/Router';
import EditNoteIcon from '@mui/icons-material/EditNote';
import PageLayout from '../common/components/PageLayout';
import SettingsMenu from './components/SettingsMenu';
import RecordingStorageCard from './components/RecordingStorageCard';
import PasswordField from '../common/components/PasswordField';
import { useTranslation } from '../common/components/LocalizationProvider';
import { useAsyncTask, useCatch } from '../reactHelper';
import { sessionActions } from '../store';
import fetchOrThrow from '../common/util/fetchOrThrow';
import { useAdministrator } from '../common/util/permissions';
import useMapStyles, { defaultActiveMapStyles } from '../map/core/useMapStyles';
import { brand } from '../common/theme/palette';

const providers = [
  {
    attribute: 'googleKey',
    name: 'Google Maps',
    url: 'https://console.cloud.google.com/google/maps-apis/credentials',
    help: 'Map Tiles API key. Without a key, basic Google tiles are used.',
  },
  {
    attribute: 'mapboxAccessToken',
    name: 'Mapbox',
    url: 'https://account.mapbox.com/access-tokens/',
  },
  {
    attribute: 'mapTilerKey',
    name: 'MapTiler',
    url: 'https://cloud.maptiler.com/account/keys/',
  },
  {
    attribute: 'bingMapsKey',
    name: 'Bing Maps',
    url: 'https://www.bingmapsportal.com/',
  },
  {
    attribute: 'tomTomKey',
    name: 'TomTom',
    url: 'https://developer.tomtom.com/',
  },
  {
    attribute: 'hereKey',
    name: 'HERE',
    url: 'https://platform.here.com/admin/apps',
  },
  {
    attribute: 'locationIqKey',
    name: 'LocationIQ',
    url: 'https://my.locationiq.com/',
    help: 'Optional. A shared demo key is used when empty.',
  },
];

const smsPresets = [
  {
    id: 'xmartApp',
    name: 'XMart SMS app (recommended)',
    url: '',
    template: '',
    help: 'Install the XMart SMS app on an Android phone with an SMS package, open it, enter this server address and the gateway token below, and press Start. Every SMS is shown in the app and in the history below.',
  },
  {
    id: 'smsgate',
    name: 'Android phone (SMS Gateway for Android)',
    url: 'https://api.sms-gate.app/3rdparty/v1/message',
    template: '{"textMessage":{"text":"{message}"},"phoneNumbers":["{phone}"]}',
    help: 'Install "SMS Gateway for Android" (sms-gate.app) on a spare Android phone, turn on Cloud server, and copy the username and password shown in the app. SMS are sent from that phone\'s SIM.',
  },
  {
    id: 'traccar',
    name: 'Traccar SMS Gateway app',
    url: 'https://www.traccar.org/sms/',
    template: '{"to":"{phone}","message":"{message}"}',
    help: 'Install the Traccar SMS Gateway app, and put its Cloud Service token into "Authorization header value". The API URL stays https://www.traccar.org/sms/.',
  },
  {
    id: 'custom',
    name: 'Custom HTTP SMS API',
    url: '',
    template: '',
    help: 'Use any SMS provider with an HTTP API. Put {phone} and {message} where the provider expects them.',
  },
];

const hexColor = /^#([0-9A-Fa-f]{3}){1,2}$/;

const useStyles = makeStyles()((theme) => ({
  container: {
    paddingTop: theme.spacing(2),
    paddingBottom: theme.spacing(4),
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
  },
  header: {
    '& .MuiCardHeader-avatar': {
      color: theme.palette.primary.main,
    },
    '& .MuiCardHeader-title': {
      fontWeight: 700,
      fontSize: '1rem',
    },
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
    gap: theme.spacing(2),
  },
  provider: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5),
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 8,
  },
  providerTitle: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  maps: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  },
  colorRow: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 6,
    border: `1px solid ${theme.palette.divider}`,
    padding: 0,
    cursor: 'pointer',
  },
  footer: {
    position: 'sticky',
    bottom: 0,
    display: 'flex',
    justifyContent: 'flex-end',
    gap: theme.spacing(1),
    padding: theme.spacing(1.5, 0),
    backgroundColor: theme.palette.background.default,
  },
}));

const ColorField = ({ label, value, fallback, onChange }) => {
  const { classes } = useStyles();
  return (
    <div className={classes.colorRow}>
      <input
        type="color"
        className={classes.swatch}
        value={hexColor.test(value || '') ? value : fallback}
        onChange={(e) => onChange(e.target.value)}
      />
      <TextField
        fullWidth
        label={label}
        value={value || ''}
        placeholder={fallback}
        error={Boolean(value) && !hexColor.test(value)}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};

// XMart SMS app: the phone signs in with this token and takes the SMS from the server
const newToken = () =>
  Array.from(window.crypto.getRandomValues(new Uint8Array(18)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');

const XmartSmsAppFields = ({ attributes, setAttribute }) => {
  const [history, setHistory] = useState(null);
  const loadHistory = useCatch(async () => {
    const response = await fetchOrThrow('api/xmart/sms-gateway/history?limit=50');
    setHistory(await response.json());
  });
  const token = attributes['xm.sms.appToken'] || '';
  const online = history && history.lastContact && Date.now() - history.lastContact < 90000;
  return (
    <>
      <TextField
        label="Server address (in the app)"
        value={window.location.origin}
        InputProps={{ readOnly: true }}
      />
      <TextField
        label="Gateway token (in the app)"
        value={token}
        InputProps={{ readOnly: true }}
        helperText={
          token
            ? 'Type this into the XMart SMS app. Save the page after making a new one.'
            : 'Press "New token", then Save.'
        }
      />
      <div style={{ display: 'flex', gap: 8, gridColumn: '1 / -1', flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={() => setAttribute('xm.sms.appToken', newToken())}>
          New token
        </Button>
        <Button variant="outlined" onClick={loadHistory}>
          Show sent SMS
        </Button>
        {history && (
          <Typography
            variant="body2"
            sx={{ alignSelf: 'center' }}
            color={online ? 'success.main' : 'error.main'}
          >
            {online
              ? 'Phone connected'
              : `Phone not connected${history.lastContact ? ` (last ${new Date(history.lastContact).toLocaleString()})` : ''}`}
          </Typography>
        )}
      </div>
      {history && (
        <div style={{ gridColumn: '1 / -1', maxHeight: 320, overflow: 'auto' }}>
          {history.messages.length === 0 && (
            <Typography color="textSecondary">No SMS since the server started.</Typography>
          )}
          {history.messages.map((m) => (
            <div
              key={m.id}
              style={{ padding: '6px 0', borderBottom: '1px solid rgba(0,0,0,0.08)' }}
            >
              <Typography variant="body2">
                <b>{m.phone}</b>
                {' · '}
                <span
                  style={{
                    color:
                      m.status === 'failed'
                        ? '#DC2626'
                        : m.status === 'delivered' || m.status === 'sent'
                          ? '#16A34A'
                          : '#64748B',
                  }}
                >
                  {m.status}
                </span>
                {' · '}
                {new Date(m.created).toLocaleString()}
                {m.error ? ` · ${m.error}` : ''}
              </Typography>
              <Typography variant="caption" color="textSecondary">
                {m.message}
              </Typography>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

// Texts customers get for each alert (SMS / WhatsApp). Empty = the default (shown as placeholder).
// Stored as server attributes xm.msg.sms.<type> and xm.msg.wa.<type>, saved with this page.
const CustomerMessagesCard = ({ attributes, setAttribute, headerClass }) => {
  const [info, setInfo] = useState(null);
  const [channel, setChannel] = useState('sms');
  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/xmart/sms-gateway/messages', { signal });
    setInfo(await response.json());
  }, []);
  return (
    <Card variant="outlined">
      <CardHeader
        className={headerClass}
        avatar={<EditNoteIcon />}
        title="Customer messages"
        subheader="The texts customers get for each alert. Leave a box empty for the default text (grey)."
      />
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {!info ? (
          <Typography color="textSecondary">
            Loading… (update the server if this stays empty)
          </Typography>
        ) : (
          <>
            <Typography variant="body2" color="textSecondary">
              {`Filled in for each alert: ${info.placeholders.map((p) => `{${p}}`).join('  ')}`}
            </Typography>
            <Tabs value={channel} onChange={(_, v) => setChannel(v)}>
              <Tab value="sms" label="SMS" />
              <Tab value="wa" label="WhatsApp" />
            </Tabs>
            {channel === 'sms' && (
              <Typography variant="body2" color="textSecondary">
                Keep SMS short: 160 letters is one SMS; Urdu or emoji make it 70 letters.
              </Typography>
            )}
            {info.types.map((type) => {
              const key = `xm.msg.${channel}.${type.type}`;
              const fallback = channel === 'sms' ? type.sms : type.wa;
              const value = attributes[key] || '';
              return (
                <TextField
                  key={key}
                  label={type.label}
                  value={value}
                  onChange={(e) => setAttribute(key, e.target.value)}
                  placeholder={fallback}
                  multiline
                  minRows={channel === 'sms' ? 2 : 4}
                  slotProps={{ inputLabel: { shrink: true } }}
                  helperText={
                    channel === 'sms' ? `${(value || fallback).length} letters` : undefined
                  }
                />
              );
            })}
          </>
        )}
      </CardContent>
    </Card>
  );
};

// attributes changed on the page since it opened (kept when the fresh server arrives)
const diff = (before, after) =>
  Object.fromEntries(Object.entries(after || {}).filter(([k, v]) => before?.[k] !== v));

const IntegrationsPage = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();
  const admin = useAdministrator();

  const original = useSelector((state) => state.session.server);
  const [item, setItem] = useState(() => ({
    ...original,
    attributes: { ...original.attributes },
  }));
  const [saved, setSaved] = useState(false);
  // the server loaded before signing in has the secrets hidden ("***"): load it again as admin
  useAsyncTask(async ({ signal }) => {
    const response = await fetchOrThrow('api/server', { signal });
    const fresh = await response.json();
    dispatch(sessionActions.updateServer(fresh));
    setItem((current) => ({
      ...current,
      attributes: { ...fresh.attributes, ...diff(original.attributes, current.attributes) },
    }));
    setSmsUser((u) =>
      u === (original.attributes['xm.sms.user'] || '') ? fresh.attributes['xm.sms.user'] || '' : u,
    );
  }, []);
  const [smsUser, setSmsUser] = useState(original.attributes['xm.sms.user'] || '');
  const [smsPassword, setSmsPassword] = useState('');

  const mapStyles = useMapStyles();

  const attributes = item.attributes || {};
  const setAttribute = (key, value) => {
    const updated = { ...attributes };
    if (value === '' || value === null || value === undefined) {
      delete updated[key];
    } else {
      updated[key] = value;
    }
    setItem({ ...item, attributes: updated });
  };

  const activeMaps = (attributes.activeMapStyles || defaultActiveMapStyles).split(',');
  const toggleMap = (id) => {
    const next = activeMaps.includes(id)
      ? activeMaps.filter((it) => it !== id)
      : [...activeMaps, id];
    setAttribute('activeMapStyles', next.join(','));
  };

  // A paid map becomes usable once its key is entered on this page.
  const isUsable = (style) =>
    style.available || (style.attribute && Boolean(attributes[style.attribute]));

  const handleSave = useCatch(async () => {
    const payload = { ...item, attributes: { ...item.attributes } };
    if (payload.attributes['xm.sms.provider'] === 'smsgate' && smsUser) {
      payload.attributes['xm.sms.user'] = smsUser;
      if (smsPassword) {
        payload.attributes['xm.sms.authorization'] =
          `Basic ${window.btoa(String.fromCharCode(...new TextEncoder().encode(`${smsUser}:${smsPassword}`)))}`;
      }
    }
    const response = await fetchOrThrow('api/server', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    dispatch(sessionActions.updateServer(await response.json()));
    setSaved(true);
  });

  if (!admin) {
    return null;
  }

  return (
    <PageLayout menu={<SettingsMenu />} breadcrumbs={['settingsTitle', 'xmApiSettings']}>
      <Container maxWidth="lg" className={classes.container}>
        <Alert severity="info">{t('xmApiSettingsHelp')}</Alert>

        <Card variant="outlined">
          <CardHeader
            className={classes.header}
            avatar={<KeyIcon />}
            title={t('xmMapProviders')}
            subheader={t('xmPaidMaps')}
          />
          <CardContent className={classes.grid}>
            {providers.map((provider) => {
              const configured = Boolean(attributes[provider.attribute]);
              return (
                <div key={provider.attribute} className={classes.provider}>
                  <div className={classes.providerTitle}>
                    <Typography fontWeight={700}>{provider.name}</Typography>
                    <Chip
                      size="small"
                      label={configured ? 'Configured' : 'Not set'}
                      color={configured ? 'success' : 'default'}
                      variant={configured ? 'filled' : 'outlined'}
                    />
                  </div>
                  <PasswordField
                    label="API key"
                    value={attributes[provider.attribute] || ''}
                    onChange={(e) => setAttribute(provider.attribute, e.target.value.trim())}
                  />
                  <Typography variant="caption" color="textSecondary">
                    {provider.help ? `${provider.help} ` : ''}
                    <Link href={provider.url} target="_blank" rel="noopener">
                      Get key
                    </Link>
                  </Typography>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader className={classes.header} avatar={<MapIcon />} title={t('xmEnabledMaps')} />
          <CardContent>
            <FormControl sx={{ minWidth: 280, mb: 2 }}>
              <InputLabel>{t('xmDefaultMap')}</InputLabel>
              <Select
                label={t('xmDefaultMap')}
                value={item.map || 'googleRoad'}
                onChange={(e) => setItem({ ...item, map: e.target.value })}
              >
                {mapStyles.filter(isUsable).map((style) => (
                  <MenuItem key={style.id} value={style.id}>
                    {style.title}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            {['free', 'paid'].map((category) => (
              <Box key={category} sx={{ mb: 1 }}>
                <Typography variant="subtitle2" color="primary" gutterBottom>
                  {category === 'free' ? t('xmFreeMaps') : t('xmPaidMaps')}
                </Typography>
                <div className={classes.maps}>
                  {mapStyles
                    .filter((style) => style.category === category && style.id !== 'custom')
                    .map((style) => {
                      const usable = isUsable(style);
                      return (
                        <FormControlLabel
                          key={style.id}
                          disabled={!usable}
                          control={
                            <Checkbox
                              size="small"
                              checked={usable && activeMaps.includes(style.id)}
                              onChange={() => toggleMap(style.id)}
                            />
                          }
                          label={
                            <Typography variant="body2">
                              {style.title}
                              {!usable && (
                                <Typography component="span" variant="caption" color="error">
                                  {` (${t('xmNeedsKey')})`}
                                </Typography>
                              )}
                            </Typography>
                          }
                        />
                      );
                    })}
                </div>
              </Box>
            ))}
            <TextField
              fullWidth
              sx={{ mt: 1 }}
              label={t('mapCustomLabel')}
              helperText="https://example.com/tiles/{z}/{x}/{y}.png"
              value={item.mapUrl || ''}
              onChange={(e) => setItem({ ...item, mapUrl: e.target.value })}
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader
            className={classes.header}
            avatar={<SmsIcon />}
            title={t('xmSmsGateway')}
            subheader={t('xmSmsGatewayHelp')}
            action={
              <FormControlLabel
                label={
                  attributes['xm.sms.enabled'] === false ? 'SMS sending OFF' : 'SMS sending ON'
                }
                labelPlacement="start"
                sx={{
                  color: attributes['xm.sms.enabled'] === false ? 'error.main' : 'success.main',
                }}
                control={
                  <Switch
                    checked={attributes['xm.sms.enabled'] !== false}
                    onChange={(e) =>
                      setAttribute('xm.sms.enabled', e.target.checked ? true : false)
                    }
                  />
                }
              />
            }
          />
          <CardContent className={classes.grid}>
            <FormControl>
              <InputLabel>{t('xmSmsProvider')}</InputLabel>
              <Select
                label={t('xmSmsProvider')}
                value={attributes['xm.sms.provider'] || ''}
                onChange={(e) => {
                  const preset = smsPresets.find((it) => it.id === e.target.value);
                  const updated = { ...attributes, 'xm.sms.provider': preset.id };
                  if (preset.url) updated['xm.sms.url'] = preset.url;
                  if (preset.template) updated['xm.sms.template'] = preset.template;
                  setItem({ ...item, attributes: updated });
                }}
              >
                {smsPresets.map((preset) => (
                  <MenuItem key={preset.id} value={preset.id}>
                    {preset.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            {attributes['xm.sms.provider'] === 'xmartApp' ? (
              <XmartSmsAppFields attributes={attributes} setAttribute={setAttribute} />
            ) : (
              <>
                <TextField
                  label="API URL"
                  value={attributes['xm.sms.url'] || ''}
                  onChange={(e) => setAttribute('xm.sms.url', e.target.value.trim())}
                />
                {attributes['xm.sms.provider'] === 'smsgate' ? (
                  <>
                    <TextField
                      label={t('xmUsername')}
                      value={smsUser}
                      onChange={(e) => setSmsUser(e.target.value)}
                    />
                    <PasswordField
                      label={t('userPassword')}
                      value={smsPassword}
                      placeholder={attributes['xm.sms.authorization'] ? '••••••••' : ''}
                      onChange={(e) => setSmsPassword(e.target.value)}
                    />
                  </>
                ) : (
                  <PasswordField
                    label="Authorization header value"
                    value={attributes['xm.sms.authorization'] || ''}
                    onChange={(e) => setAttribute('xm.sms.authorization', e.target.value)}
                  />
                )}
                <TextField
                  label="Request body"
                  multiline
                  minRows={2}
                  value={attributes['xm.sms.template'] || ''}
                  helperText="{phone} {message}"
                  onChange={(e) => setAttribute('xm.sms.template', e.target.value)}
                  sx={{ gridColumn: '1 / -1' }}
                />
              </>
            )}
            {smsPresets.find((it) => it.id === attributes['xm.sms.provider'])?.help && (
              <Alert severity="info" sx={{ gridColumn: '1 / -1' }}>
                {smsPresets.find((it) => it.id === attributes['xm.sms.provider']).help}
              </Alert>
            )}
          </CardContent>
        </Card>

        {admin && (
          <CustomerMessagesCard
            attributes={attributes}
            setAttribute={setAttribute}
            headerClass={classes.header}
          />
        )}

        <Card variant="outlined">
          <CardHeader
            className={classes.header}
            avatar={<WhatsAppIcon sx={{ color: '#25D366' }} />}
            title={t('xmWhatsappGateway')}
            subheader={t('xmWhatsappGatewayHelp')}
          />
          <CardContent className={classes.grid}>
            <PasswordField
              label="API secret"
              value={attributes['xm.wa.secret'] || ''}
              onChange={(e) => setAttribute('xm.wa.secret', e.target.value.trim())}
            />
            <TextField
              label={t('xmWhatsappAccount')}
              helperText={t('xmWhatsappAccountHelp')}
              value={attributes['xm.wa.account'] || ''}
              onChange={(e) => setAttribute('xm.wa.account', e.target.value.trim())}
            />
            <TextField
              label="API URL"
              value={attributes['xm.wa.url'] ?? 'https://xmartsender.com/api/send/whatsapp'}
              onChange={(e) => setAttribute('xm.wa.url', e.target.value.trim())}
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader
            className={classes.header}
            avatar={<RouterIcon />}
            title={t('xmTrackerSetup')}
          />
          <CardContent className={classes.grid}>
            <TextField
              label={t('xmDeviceHost')}
              placeholder={window.location.hostname}
              helperText={t('xmDeviceHostHelp')}
              value={attributes['xm.deviceHost'] || ''}
              onChange={(e) => setAttribute('xm.deviceHost', e.target.value.trim())}
            />
            <TextField
              label={t('xmServerCommandOverride')}
              placeholder="SERVER,{mode},{host},{port},0#"
              helperText={t('xmServerCommandHelp')}
              value={attributes['xm.serverCommand'] || ''}
              onChange={(e) => setAttribute('xm.serverCommand', e.target.value)}
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader
            className={classes.header}
            avatar={<StraightenIcon />}
            title={t('sharedPreferences')}
          />
          <CardContent className={classes.grid}>
            <FormControl>
              <InputLabel>{t('settingsSpeedUnit')}</InputLabel>
              <Select
                label={t('settingsSpeedUnit')}
                value={attributes.speedUnit || 'kmh'}
                onChange={(e) => setAttribute('speedUnit', e.target.value)}
              >
                <MenuItem value="kmh">{t('sharedKmh')}</MenuItem>
                <MenuItem value="mph">{t('sharedMph')}</MenuItem>
                <MenuItem value="kn">{t('sharedKn')}</MenuItem>
              </Select>
            </FormControl>
            <FormControl>
              <InputLabel>{t('settingsDistanceUnit')}</InputLabel>
              <Select
                label={t('settingsDistanceUnit')}
                value={attributes.distanceUnit || 'km'}
                onChange={(e) => setAttribute('distanceUnit', e.target.value)}
              >
                <MenuItem value="km">{t('sharedKm')}</MenuItem>
                <MenuItem value="mi">{t('sharedMi')}</MenuItem>
                <MenuItem value="nmi">{t('sharedNmi')}</MenuItem>
              </Select>
            </FormControl>
            <TextField
              label={t('sharedTimezone')}
              placeholder="Asia/Karachi"
              value={attributes.timezone || ''}
              onChange={(e) => setAttribute('timezone', e.target.value)}
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader className={classes.header} avatar={<PaletteIcon />} title={t('xmBranding')} />
          <CardContent className={classes.grid}>
            <TextField
              label={t('xmAppTitle')}
              placeholder="XMart Track"
              value={attributes.title || ''}
              onChange={(e) => setAttribute('title', e.target.value)}
            />
            <TextField
              label="Logo URL"
              value={attributes.logo || ''}
              onChange={(e) => setAttribute('logo', e.target.value)}
            />
            <ColorField
              label={t('xmPrimaryColor')}
              value={attributes.colorPrimary}
              fallback={brand.teal}
              onChange={(value) => setAttribute('colorPrimary', value)}
            />
            <ColorField
              label={t('xmNavColor')}
              value={attributes.colorNav}
              fallback={brand.tealDark}
              onChange={(value) => setAttribute('colorNav', value)}
            />
            {/* shown to dealers on their dashboard (My Service Provider card and app QR code) */}
            <TextField
              label="Service provider name (dealer dashboard)"
              placeholder="XMart Track"
              value={attributes['xm.provider.name'] || ''}
              onChange={(e) => setAttribute('xm.provider.name', e.target.value)}
            />
            <TextField
              label="Service provider contact person"
              value={attributes['xm.provider.contact'] || ''}
              onChange={(e) => setAttribute('xm.provider.contact', e.target.value)}
            />
            <TextField
              label="Service provider telephone"
              value={attributes['xm.provider.phone'] || ''}
              onChange={(e) => setAttribute('xm.provider.phone', e.target.value)}
            />
            <TextField
              label="App download link (QR code on the dashboard)"
              placeholder="https://github.com/xmarthost/XMart-Track/releases/download/android-latest/XMartTrack.apk"
              value={attributes['xm.appUrl'] || ''}
              onChange={(e) => setAttribute('xm.appUrl', e.target.value)}
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardHeader className={classes.header} avatar={<DnsIcon />} title={t('settingsServer')} />
          <CardContent>
            <Typography variant="body2" gutterBottom>
              {`${t('xmGeocoding')}: `}
              <Chip
                size="small"
                label={original.geocoderEnabled ? t('xmEnabled') : t('xmDisabled')}
                color={original.geocoderEnabled ? 'success' : 'default'}
              />
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Address lookup, SMS gateway, email (SMTP) and push notifications are configured in the
              server config file (conf/traccar.xml). The installer will ask for these values.
            </Typography>
            <Button sx={{ mt: 1 }} onClick={() => navigate('/settings/server')}>
              {t('settingsServer')} →
            </Button>
          </CardContent>
        </Card>

        {admin && <RecordingStorageCard />}

        <div className={classes.footer}>
          <Button variant="outlined" onClick={() => navigate(-1)}>
            {t('sharedCancel')}
          </Button>
          <Button variant="contained" onClick={handleSave}>
            {t('sharedSave')}
          </Button>
        </div>
      </Container>
      <Snackbar
        open={saved}
        autoHideDuration={3000}
        onClose={() => setSaved(false)}
        message={t('xmSaved')}
      />
    </PageLayout>
  );
};

export default IntegrationsPage;
