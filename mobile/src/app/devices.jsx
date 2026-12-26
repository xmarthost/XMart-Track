import { useEffect, useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Alert, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson, getBase } from '../api/server';
import { useApp } from '../state/AppState';
import { colors, formatDateTime } from '../state/status';
import { ICON_COLOR_KEY, ICON_KEY, vehicleImages, vehicleTypes } from '../state/vehicleLook';
import { CustomerField } from '../components/ParentPicker';
import { Button, Card, Chips, Code, Empty, Field, SwitchRow, ui, useContentStyle } from '../components/ui';
import ExpiryPicker, { expiryColor, expiryText } from '../components/ExpiryPicker';
import ModelPicker from '../components/ModelPicker';
import { findModel, setupFor } from '../state/trackerSetup';
import { isManager, rightsOf } from '../state/role';
import PhoneList, { phonesToSave } from '../components/PhoneList';
import { phoneList, prettyPhone } from '../state/phone';

const apns = [
  { value: 'jazzconnect.mobilinkworld.com', label: 'Jazz' },
  { value: 'zonginternet', label: 'Zong' },
  { value: 'internet', label: 'Telenor' },
  { value: 'ufone.internet', label: 'Ufone' },
];
const baseHost = () => getBase().replace(/^\w+:\/\//, '').split(/[/:]/)[0];
const isIp = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
const blank = { id: null, name: '', uniqueId: '', phone: '', model: 'WanWay G19S', attributes: {} };
const WA_NUMBERS = 'xm.whatsappNumbers';
const WA_ALSO_ACCOUNT = 'xm.whatsappAlsoAccount'; // old setting, removed on save
const PARK_ALARM = 'xm.parkAlarm';
// where engine on/off comes from: the tracker's ACC wire, or (dash cams with ACC on constant power) voltage and movement
const IGNITION_FROM = 'xm.ignitionFrom';
const ignitionOptions = [
  { value: 'acc', label: 'Tracker ACC wire' },
  { value: 'auto', label: 'Voltage & movement' },
];
const toEditing = (device) => ({
  ...blank,
  ...device,
  phone: device.phone || '',
  attributes: device.attributes || {},
  whatsapp: phoneList(device.attributes?.[WA_NUMBERS]).map(prettyPhone),
  // the server keeps the speed limit in knots; shown in km/h
  speedKmh: device.attributes?.speedLimit ? String(Math.round(device.attributes.speedLimit * 1.852)) : '',
});

export default function Devices() {
  const contentStyle = useContentStyle();
  const { devices, refresh, user, deviceById } = useApp();
  const manager = isManager(user);
  const rights = rightsOf(user);
  const { id: openId, add, customer: customerParam } = useLocalSearchParams();
  const [editing, setEditing] = useState(null);
  const [host, setHost] = useState('');
  const [apn, setApn] = useState(apns[0].value);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(null);
  const [customers, setCustomers] = useState([]); // dealer / admin: customers a new vehicle can be given to
  const [giveTo, setGiveTo] = useState(customerParam ? Number(customerParam) : null);

  useEffect(() => {
    api('api/server')
      .then((server) => setHost(server.attributes?.['xm.deviceHost'] || baseHost()))
      .catch(() => setHost(baseHost()));
  }, []);

  useEffect(() => {
    if (!manager) return;
    api('api/xmart/dealer')
      .then((d) => setCustomers(d.customers.filter((c) => !c.dealer)))
      .catch(() => setCustomers([]));
  }, [manager]);

  // "Add a tracker" from Me / the dealer portal: open the add form directly
  useEffect(() => {
    if (add && rights.addTrackers) {
      const inYear = new Date();
      inYear.setFullYear(inYear.getFullYear() + 1);
      inYear.setHours(23, 59, 59, 0);
      setEditing({ ...blank, whatsapp: [], expirationTime: inYear.toISOString() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [add]);

  // opened from the vehicle card (pencil): edit that vehicle directly
  useEffect(() => {
    const device = openId && deviceById(Number(openId));
    if (device) setEditing(toEditing(device));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  const list = Object.values(devices).sort((a, b) => a.name.localeCompare(b.name));
  // the chosen model decides the port and the setup commands (every Traccar model, see trackerSetup.js)
  const model = findModel((added || editing)?.model) || findModel('WanWay G19S');
  const setup = setupFor(model, host, apn);

  const save = async () => {
    const imei = editing.uniqueId.trim();
    if (!editing.name.trim() || !imei) {
      Alert.alert('Device', 'Name and IMEI are required.');
      return;
    }
    if (!editing.id && !/^\d{10,17}$/.test(imei)) {
      Alert.alert('Device', 'IMEI should be 10–17 digits (printed on the tracker label).');
      return;
    }
    setSaving(true);
    try {
      const attributes = { ...(editing.attributes || {}) };
      const numbers = phonesToSave(editing.whatsapp);
      if (numbers) attributes[WA_NUMBERS] = numbers;
      else delete attributes[WA_NUMBERS];
      delete attributes[WA_ALSO_ACCOUNT]; // account-wide numbers are not used any more
      if (attributes[PARK_ALARM]) attributes[PARK_ALARM] = true;
      else delete attributes[PARK_ALARM];
      if (!attributes[ICON_KEY] || attributes[ICON_KEY] === 'sedan') delete attributes[ICON_KEY];
      delete attributes[ICON_COLOR_KEY]; // colours follow the state for everyone
      const kmh = Number(String(editing.speedKmh || '').replace(/[^\d.]/g, ''));
      if (kmh > 0) attributes.speedLimit = Math.round((kmh / 1.852) * 100) / 100;
      else delete attributes.speedLimit;
      const { whatsapp, speedKmh, ...rest } = editing;
      const body = { ...rest, attributes, name: editing.name.trim(), uniqueId: imei, phone: editing.phone.trim() || null };
      if (!body.id) delete body.id;
      const saved = await apiJson(editing.id ? `api/devices/${editing.id}` : 'api/devices', editing.id ? 'PUT' : 'POST', body);
      // a new vehicle can go straight to a customer's account (it stays on the dealer's too)
      if (!editing.id && manager && giveTo) {
        await apiJson('api/permissions', 'POST', { userId: giveTo, deviceId: saved.id }).catch((e) =>
          Alert.alert('Customer', `Vehicle added, but giving it to the customer failed: ${e.message || e}`),
        );
      }
      await refresh().catch(() => {});
      if (!editing.id) setAdded(saved);
      setEditing(null);
    } catch (error) {
      Alert.alert('Save failed', String(error.message || error));
    } finally {
      setSaving(false);
    }
  };

  const remove = (device) =>
    Alert.alert('Delete device', `Delete ${device.name}? Its history is deleted too.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiJson(`api/devices/${device.id}`, 'DELETE');
            await refresh().catch(() => {});
            setEditing(null);
          } catch (error) {
            Alert.alert('Delete failed', String(error.message || error));
          }
        },
      },
    ]);

  const sms = (phone, text) => Linking.openURL(`sms:${phone || ''}?body=${encodeURIComponent(text)}`);

  const setupCard = (device) => (
    <Card title={setup.video ? 'Camera setup over WiFi' : 'Tracker setup by SMS'} subtitle={setup.video ? `${setup.name} • do these steps on your phone near the camera.` : `${setup.name} • send these from your phone to the SIM inside the tracker, one by one.`}>
      <Field label="Server address (IP works on every tracker)" value={host} onChangeText={setHost} autoCapitalize="none" />
      <Text style={[ui.label, { marginTop: 10 }]}>{setup.ports.length > 1 ? 'Server ports (TCP)' : 'Server port (TCP)'}</Text>
      <Code>{setup.ports.length ? setup.ports.map((p) => `${host}:${p.port} (${p.protocol})`).join('\n') : 'Not supported'}</Code>
      <Text style={[ui.label, { marginTop: 12 }]}>Internet (APN) of the tracker SIM</Text>
      <Chips options={apns} value={apn} onChange={setApn} />
      {setup.steps.map((step, index) => (
        <View key={step.label}>
          <Text style={[ui.label, { marginTop: 14 }]}>{`${index + 1}. ${step.label}`}</Text>
          <Code>{step.command}</Code>
          {!step.wifi && <Button title="Send by SMS" icon="sms" outline style={{ marginTop: 8 }} onPress={() => sms(device?.phone, step.command)} />}
        </View>
      ))}
      {setup.note ? <Text style={[ui.help, { marginTop: 10 }]}>{setup.note}</Text> : null}
      <Text style={[ui.help, { marginTop: 10 }]}>The tracker shows online here within a minute after it connects.</Text>
    </Card>
  );

  if (editing) {
    return (
      <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: editing.id ? 'Vehicle Settings' : 'Add a Tracker' }} />
        <Card title={editing.id ? 'Vehicle Details' : 'New Tracker'}>
          <Field label="Vehicle name" value={editing.name} onChangeText={(name) => setEditing({ ...editing, name })} placeholder="LEA-19-961" />
          <Field
            label="IMEI"
            value={editing.uniqueId}
            onChangeText={(uniqueId) => setEditing({ ...editing, uniqueId })}
            editable={manager || !editing.id}
            keyboardType="number-pad"
            placeholder="15 digits on the tracker label"
          />
          <Field
            label="Tracker SIM number"
            value={editing.phone || ''}
            onChangeText={(phone) => setEditing({ ...editing, phone })}
            keyboardType="phone-pad"
            placeholder="03001234567"
          />
          <Text style={[ui.label, { marginTop: 12 }]}>Tracker model</Text>
          <ModelPicker value={editing.model} onChange={(value) => setEditing({ ...editing, model: value })} />
        </Card>
        <Card title="Icon on the map" subtitle="Choose the vehicle type.">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {vehicleTypes.map((type) => {
              const active = (editing.attributes?.[ICON_KEY] || 'sedan') === type.key;
              const shown = 'green';
              return (
                <Pressable
                  key={type.key}
                  onPress={() => setEditing({ ...editing, attributes: { ...editing.attributes, [ICON_KEY]: type.key } })}
                  style={{
                    width: 72,
                    alignItems: 'center',
                    paddingVertical: 6,
                    borderRadius: 12,
                    borderWidth: 2,
                    borderColor: active ? colors.teal : 'transparent',
                    backgroundColor: active ? colors.subtle : 'transparent',
                  }}
                >
                  <Image source={vehicleImages[`${type.key}-${shown}`]} style={{ width: 44, height: 44 }} />
                  <Text style={{ fontSize: 11, color: colors.muted, marginTop: 2 }} numberOfLines={1}>
                    {type.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[ui.help, { marginTop: 10 }]}>
            The colour shows the state, the same for every customer: green moving, orange idle (engine on), blue static, red offline.
          </Text>
        </Card>
        <Card
          title="Alert Numbers (WhatsApp & SMS)"
          subtitle="This vehicle's alerts are sent to these numbers by WhatsApp and SMS, for example the owner or the driver's family. Enter the number with or without 0; +92 is added automatically."
        >
          <PhoneList value={editing.whatsapp || []} onChange={(whatsapp) => setEditing({ ...editing, whatsapp })} />
          <Text style={[ui.help, { marginTop: 8 }]}>
            Only these numbers receive this vehicle's alerts.
          </Text>
        </Card>
        <Card
          title="Ignition (engine ON / OFF)"
          subtitle="Dash cams are often wired with ACC on constant power so the cameras work while parked. They then always say ACC ON and a parked car shows Idle."
        >
          <Chips
            options={ignitionOptions}
            value={editing.attributes?.[IGNITION_FROM] || (findModel(editing.model)?.video ? 'auto' : 'acc')}
            onChange={(value) => setEditing({ ...editing, attributes: { ...editing.attributes, [IGNITION_FROM]: value } })}
          />
          <Text style={[ui.help, { marginTop: 8 }]}>
            Voltage & movement: engine ON while the battery shows charging voltage (above 13.2 V, trucks 26.4 V) or the vehicle moved in the last 5 minutes. ACC OFF from the tracker is always trusted. Video cameras use this by default.
          </Text>
        </Card>
        <Card title="Speed limit" subtitle="Overspeed alert (and voice alert) when this vehicle drives faster than this.">
          <Field
            label="Speed limit (km/h)"
            value={editing.speedKmh || ''}
            onChangeText={(speedKmh) => setEditing({ ...editing, speedKmh: speedKmh.replace(/[^\d]/g, '') })}
            keyboardType="number-pad"
            placeholder="e.g. 80 (empty = no limit)"
            help="Empty: the limit for all vehicles applies, if the administrator set one."
          />
        </Card>
        <Card title="Theft protection" subtitle="Alert when this vehicle moves while ACC is OFF (towing, theft at night).">
          <SwitchRow
            label="Alert if moved while ACC is OFF"
            value={Boolean(editing.attributes?.[PARK_ALARM])}
            onValueChange={(on) => setEditing({ ...editing, attributes: { ...editing.attributes, [PARK_ALARM]: on } })}
          />
          <Text style={[ui.help, { marginTop: 8 }]}>
            Sent as an alarm: keep "Alarms" switched on in Me → SMS alerts. Needs the ignition (ACC) wire.
          </Text>
        </Card>
        {manager ? (
          <Card title="Subscription (expiry)" subtitle="When this date passes the vehicle turns red, shows Expired and stops updating. Other vehicles of the customer keep working.">
            <ExpiryPicker value={editing.expirationTime || null} onChange={(expirationTime) => setEditing({ ...editing, expirationTime })} />
          </Card>
        ) : editing.expirationTime ? (
          <Card title="Subscription">
            <Text style={[ui.help, { color: expiryColor(editing.expirationTime), fontWeight: '700' }]}>{expiryText(editing.expirationTime)}</Text>
            <Text style={[ui.help, { marginTop: 4 }]}>Your dealer renews the subscription.</Text>
          </Card>
        ) : null}
        {manager && !editing.id && (
          <Card title="Customer" subtitle="Give the new vehicle to a customer now, or keep it on your account and give it later.">
            <CustomerField
              me={user}
              meName="On my account"
              meText="Keep it on my account (stock)"
              title="Give to customer"
              customers={customers}
              value={giveTo || 0}
              onChange={(value) => setGiveTo(value || null)}
            />
          </Card>
        )}
        {editing.id && setupCard(editing)}
        {rights.editVehicles || !editing.id ? (
          <Button title="Save" icon="check" loading={saving} onPress={save} />
        ) : (
          <Text style={[ui.help, { textAlign: 'center' }]}>Your dealer manages this vehicle's settings.</Text>
        )}
        <Button title="Cancel" outline color={colors.muted} onPress={() => setEditing(null)} />
        {editing.id && manager && <Button title="Delete device" icon="delete-outline" color={colors.offline} onPress={() => remove(editing)} />}
      </ScrollView>
    );
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle}>
      <Stack.Screen options={{ title: manager ? 'Vehicles' : 'My Vehicles' }} />
      {added && (
        <>
          <Card title={`${added.name} added`} subtitle="Now send the setup SMS to the tracker." />
          {setupCard(added)}
          <Button title="Done" outline onPress={() => setAdded(null)} />
        </>
      )}
      {rights.addTrackers && (
        <Button title="Add a Tracker" icon="add-circle-outline" onPress={() => router.setParams({ add: String(Date.now()) })} />
      )}
      <Card>
        {list.length === 0 && <Empty text="No devices yet" />}
        {list.map((device) => (
          <Pressable key={device.id} style={ui.row} onPress={() => setEditing(toEditing(device))}>
            <MaterialIcons name="directions-car" size={26} color={device.status === 'online' ? colors.moving : colors.inactive} />
            <View style={{ flex: 1 }}>
              <Text style={ui.rowTitle}>{device.name}</Text>
              <Text style={ui.rowSub}>{`${device.uniqueId}${device.phone ? ` • ${device.phone}` : ''}`}</Text>
              {device.attributes?.[WA_NUMBERS] ? (
                <Text style={ui.rowSub}>{`WhatsApp & SMS: ${phoneList(device.attributes[WA_NUMBERS]).map(prettyPhone).join(', ')}`}</Text>
              ) : null}
              <Text style={ui.rowSub}>{`${device.status} • ${formatDateTime(device.lastUpdate)}`}</Text>
              {device.expirationTime ? (
                <Text style={[ui.rowSub, { color: expiryColor(device.expirationTime), fontWeight: '700' }]}>{`Subscription: ${expiryText(device.expirationTime)}`}</Text>
              ) : null}
            </View>
            <MaterialIcons name="edit" size={20} color="#94A3B8" />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}
