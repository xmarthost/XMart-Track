import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { loaders, peek, refresh } from '../state/preload';
import { colors } from '../state/status';
import { Button, Card, SwitchRow, ui, useContentStyle } from '../components/ui';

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
const SMS_OFF = 'xm.smsAlertsOff';
const notificatorList = (n) => (n.notificators || '').split(',');
const isManaged = (n) => Boolean(n.attributes?.xmSms);

export default function AlertSettings() {
  const contentStyle = useContentStyle();
  const { user, setUser } = useApp();
  const [smsOn, setSmsOn] = useState(!user?.attributes?.[SMS_OFF]);
  const blocked = Boolean(user?.attributes?.['xm.rights.noSms']);
  // loaded after sign-in (state/preload.js): the switches open in their real position
  const alertsKey = `alerts-${user?.id}`;
  const fromAnswer = (answer) => {
    const [items, notificatorItems] = answer || [[], null];
    const types = (notificatorItems || []).map((it) => it.type);
    const state = {};
    alertTypes.forEach((alert) => {
      state[alert.key] = alert.types.every((type) =>
        items.some((n) => n.type === type && ['sms', WHATSAPP, PUSH].some((c) => notificatorList(n).includes(c))),
      );
    });
    return {
      items,
      available: notificatorItems
        ? { sms: types.includes('sms'), whatsapp: types.includes(WHATSAPP), push: types.includes(PUSH) }
        : { sms: true, whatsapp: true, push: false },
      state,
    };
  };
  const first = fromAnswer(peek(alertsKey));
  const [notifications, setNotifications] = useState(first.items);
  const [enabled, setEnabled] = useState(first.state);
  const [available, setAvailable] = useState(first.available);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    refresh(alertsKey, loaders.alerts)
      .then((answer) => {
        const fresh = fromAnswer(answer);
        setNotifications(fresh.items);
        setAvailable(fresh.available);
        setEnabled(fresh.state);
      })
      .catch((error) => !peek(alertsKey) && Alert.alert('Could not load alerts', String(error.message || error)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alertsKey]);

  const save = async () => {
    setSaving(true);
    try {
      if (smsOn === Boolean(user.attributes?.[SMS_OFF])) {
        const attributes = { ...user.attributes };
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
      refresh(alertsKey, loaders.alerts).catch(() => {});
      Alert.alert('Saved', 'Alert settings saved.');
    } catch (error) {
      Alert.alert('Save failed', String(error.message || error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
      <Card title="Delivery" subtitle="Alerts are sent to the numbers saved on each vehicle (vehicle settings → Alert numbers). These choices apply to every vehicle whose customer or dealer has no alert settings of their own.">
        <SwitchRow
          label="Also send alerts by SMS"
          value={smsOn && !blocked && available.sms}
          disabled={blocked || !available.sms}
          onValueChange={setSmsOn}
        />
      </Card>
      <Card title="Alert Types">
        {alertTypes.map((alert) => (
          <SwitchRow
            key={alert.key}
            label={alert.label}
            value={Boolean(enabled[alert.key])}
            onValueChange={(value) => setEnabled({ ...enabled, [alert.key]: value })}
          />
        ))}
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>
          App notifications always come. WhatsApp and SMS alerts go to each vehicle's alert numbers.
        </Text>
      </Card>
      <Button title="Save" icon="check" loading={saving} onPress={save} />
    </ScrollView>
  );
}
