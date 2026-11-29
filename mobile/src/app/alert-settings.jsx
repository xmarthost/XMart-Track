import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, SwitchRow, ui, useContentStyle } from '../components/ui';
import PhoneList, { phonesToSave } from '../components/PhoneList';
import { phoneList, prettyPhone } from '../state/phone';

// Same rules as the web page "SMS & WhatsApp", so both stay in sync.
const alertTypes = [
  { key: 'accOn', types: ['ignitionOn'], label: 'ACC ON (vehicle started)' },
  { key: 'accOff', types: ['ignitionOff'], label: 'ACC OFF (vehicle stopped)' },
  { key: 'overspeed', types: ['deviceOverspeed'], label: 'Overspeed' },
  { key: 'geofence', types: ['geofenceEnter', 'geofenceExit'], label: 'Geofence enter / exit' },
  { key: 'alarm', types: ['alarm'], label: 'Alarms (SOS, power cut, …)' },
  { key: 'offline', types: ['deviceOffline'], label: 'Device offline' },
];
const WHATSAPP = 'xmwhatsapp';
const PUSH = 'firebase';
const NUMBERS = 'xm.whatsappNumbers';
const SMS_OFF = 'xm.smsAlertsOff';
// the account's "WhatsApp & SMS numbers"; accounts that never saved them use the old SMS numbers (phone)
const accountNumbers = (user) => phoneList(user?.attributes?.[NUMBERS] || user?.phone).map(prettyPhone);
const notificatorList = (n) => (n.notificators || '').split(',');
const isManaged = (n) => Boolean(n.attributes?.xmSms);

export default function AlertSettings() {
  const contentStyle = useContentStyle();
  const { user, setUser } = useApp();
  const [numbers, setNumbers] = useState(accountNumbers(user));
  const [smsOn, setSmsOn] = useState(!user?.attributes?.[SMS_OFF]);
  const blocked = Boolean(user?.attributes?.['xm.rights.noSms']);
  const [notifications, setNotifications] = useState([]);
  const [enabled, setEnabled] = useState({});
  const [available, setAvailable] = useState({ sms: true, whatsapp: true, push: false });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(null);

  useEffect(() => {
    Promise.all([api('api/notifications'), api('api/notifications/notificators')])
      .then(([items, notificatorItems]) => {
        const types = notificatorItems.map((it) => it.type);
        setNotifications(items);
        setAvailable({ sms: types.includes('sms'), whatsapp: types.includes(WHATSAPP), push: types.includes(PUSH) });
        const state = {};
        alertTypes.forEach((alert) => {
          state[alert.key] = alert.types.every((type) =>
            items.some((n) => n.type === type && ['sms', WHATSAPP, PUSH].some((c) => notificatorList(n).includes(c))),
          );
        });
        setEnabled(state);
      })
      .catch((error) => Alert.alert('Could not load alerts', String(error.message || error)));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const wa = phonesToSave(numbers);
      if (wa !== (user.attributes?.[NUMBERS] || '') || smsOn === Boolean(user.attributes?.[SMS_OFF])) {
        const attributes = { ...user.attributes };
        if (wa) attributes[NUMBERS] = wa;
        else delete attributes[NUMBERS];
        if (smsOn) delete attributes[SMS_OFF];
        else attributes[SMS_OFF] = true;
        setUser(await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes }));
      }
      const wanted = ['web'];
      // SMS go to the same numbers as WhatsApp; whether they are sent is the switch above (and the dealer's)
      if (available.sms) wanted.push('sms');
      // app alerts (push) and WhatsApp always stay on: WhatsApp numbers are set per vehicle in its settings
      if (available.whatsapp) wanted.push(WHATSAPP);
      if (available.push) wanted.push(PUSH);
      const notificators = wanted.join(',');
      const updated = [...notifications];
      for (const alert of alertTypes) {
        for (const type of alert.types) {
          const existing = updated.find((n) => n.type === type && isManaged(n));
          const on = enabled[alert.key] && wanted.length > 1;
          if (on && !existing) {
            updated.push(
              await apiJson('api/notifications', 'POST', { type, always: true, notificators, attributes: { xmSms: true } }),
            );
          } else if (on && existing && existing.notificators !== notificators) {
            updated[updated.indexOf(existing)] = await apiJson(`api/notifications/${existing.id}`, 'PUT', {
              ...existing,
              notificators,
            });
          } else if (!on && existing) {
            await apiJson(`api/notifications/${existing.id}`, 'DELETE');
            updated.splice(updated.indexOf(existing), 1);
          }
        }
      }
      setNotifications(updated);
      Alert.alert('Saved', 'Alert settings saved.');
    } catch (error) {
      Alert.alert('Save failed', String(error.message || error));
    } finally {
      setSaving(false);
    }
  };

  const test = async (notificator) => {
    setTesting(notificator);
    try {
      await apiJson(`api/notifications/test/${notificator}`, 'POST');
      Alert.alert('Test sent', 'Check your phone for the test message.');
    } catch (error) {
      Alert.alert('Test failed', String(error.message || error));
    } finally {
      setTesting(null);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
      <Card title="WhatsApp & SMS numbers" subtitle="Alerts of your vehicles go to these numbers on WhatsApp and by SMS. A vehicle with its own numbers (vehicle settings) uses those.">
        <PhoneList value={numbers} onChange={setNumbers} help="Type the number with or without 0: +92 is added. SMS go to Pakistani mobile numbers." />
        <SwitchRow
          label="Also send alerts by SMS"
          value={smsOn && !blocked && available.sms}
          disabled={blocked || !available.sms}
          onValueChange={setSmsOn}
        />
        {blocked && <Text style={[ui.help, { color: '#B45309' }]}>SMS alerts are switched off for this account by your dealer / the admin.</Text>}
        <Button title="Send SMS test" icon="sms" outline style={{ marginTop: 10 }} loading={testing === 'sms'} onPress={() => test('sms')} />
      </Card>
      <Card title="Which alerts">
        {alertTypes.map((alert) => (
          <SwitchRow
            key={alert.key}
            label={alert.label}
            value={Boolean(enabled[alert.key])}
            onValueChange={(value) => setEnabled({ ...enabled, [alert.key]: value })}
          />
        ))}
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>
          App alerts always come. WhatsApp and SMS alerts go to the numbers above (or the vehicle's own numbers).
        </Text>
      </Card>
      <Button title="Save" icon="check" loading={saving} onPress={save} />
    </ScrollView>
  );
}
