import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { APP_FEATURES, canCreateDealers, canGiveSubCustomers, isAdmin, isDealer } from '../state/role';
import { COMMAND_CATEGORIES } from '../state/trackerCommands';
import { Button, Card, Chips, Field, SwitchRow, ui, useContentStyle } from '../components/ui';
import LoginShare, { makePassword } from '../components/LoginShare';
import ExpiryPicker, { expiryColor, expiryText } from '../components/ExpiryPicker';
import { CustomerField } from '../components/ParentPicker';


// One customer (or dealer) account: login, rights and the vehicles on the account (each vehicle has its own expiry; accounts never expire).
export default function Customer() {
  const contentStyle = useContentStyle();
  const { id, new: isNew, dealer: newDealer } = useLocalSearchParams();
  const { user, devices } = useApp();
  const admin = isAdmin(user);
  const makesDealers = canCreateDealers(user);
  const [quota, setQuota] = useState(null); // my own vehicle limit and how many are used
  const [account, setAccount] = useState(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [created, setCreated] = useState(null); // new account: login to copy / send to the customer
  const [parents, setParents] = useState([]); // accounts a new customer can be put under
  const [superior, setSuperior] = useState(0); // 0 = directly under me
  const [expiryFor, setExpiryFor] = useState(null); // vehicle whose expiry is being changed
  const [expiryValue, setExpiryValue] = useState(null);
  const [linked, setLinked] = useState([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mine, setMine] = useState(null); // vehicles that can be given to this account

  useEffect(() => {
    if (isNew) {
      setAccount({
        name: '',
        email: '',
        phone: '',
        disabled: false,
        limitCommands: false,
        // dealers: their own vehicles and customers; customers: vehicles come from the dealer / link code
        deviceLimit: newDealer ? 500 : 0,
        userLimit: newDealer ? 100 : 0,
        attributes: {},
      });
    } else {
      api(`api/users/${id}`).then(setAccount).catch((e) => Alert.alert('Account', String(e.message || e)));
    }
  }, [id, isNew, newDealer]);

  const loadLinked = useCallback(() => {
    if (!id) return;
    api(`api/devices?userId=${id}`).then(setLinked).catch(() => setLinked([]));
  }, [id]);
  useEffect(loadLinked, [loadLinked]);
  useEffect(() => {
    // the administrator can give any vehicle on the server, a dealer their own
    api(admin ? 'api/devices?all=true&excludeAttributes=true' : 'api/devices?excludeAttributes=true').then(setMine).catch(() => setMine(null));
  }, [admin]);

  useEffect(() => {
    api('api/xmart/dealer')
      .then((data) => {
        setParents(data.customers || []);
        setQuota(data.quota || null);
      })
      .catch(() => setParents([]));
  }, [isNew]);

  if (!account) return <View style={ui.screen} />;
  const info = (key) => account.attributes?.[key] || '';
  const setInfo = (key, value) => {
    const attributes = { ...(account.attributes || {}) };
    if (value) attributes[key] = value;
    else delete attributes[key];
    setAccount({ ...account, attributes });
  };
  // a customer who only has sub-customers is still a customer here
  const dealerAccount = (isDealer(account) && !account.attributes?.['xm.subParent']) || Boolean(newDealer && isNew);
  const set = (changes) => setAccount({ ...account, ...changes });
  const setDealer = (on) => {
    const attributes = { ...(account.attributes || {}) };
    delete attributes['xm.subParent'];
    if (!on) {
      delete attributes['xm.rights.subDealers'];
      delete attributes['xm.rights.subCustomers'];
    }
    setAccount({ ...account, attributes, userLimit: on ? -1 : 0, deviceLimit: on ? (account.deviceLimit > 0 ? account.deviceLimit : 500) : 0 });
  };
  // rights kept on the customer's account (user attributes xm.rights.*), see state/role.js
  const rightsAttr = account.attributes || {};
  const listOf = (key) => new Set(String(rightsAttr[key] || '').split(',').filter(Boolean));
  const hiddenGroups = listOf('xm.rights.commandGroups');
  const hiddenFeatures = listOf('xm.rights.hide');
  const setRight = (key, value) => {
    const attributes = { ...rightsAttr };
    if (value === undefined || value === '') delete attributes[key];
    else attributes[key] = value;
    setAccount({ ...account, attributes });
  };
  // playback also switches the server's report access (disableReports), in one update
  const setPlayback = (on) => {
    const next = new Set(hiddenFeatures);
    if (on) next.delete('playback');
    else next.add('playback');
    const attributes = { ...rightsAttr };
    if (next.size) attributes['xm.rights.hide'] = [...next].join(',');
    else delete attributes['xm.rights.hide'];
    setAccount({ ...account, disableReports: !on, attributes });
  };
  // a switch ON removes the item from the hidden list, OFF adds it
  const setList = (key, current, item, on) => {
    const next = new Set(current);
    if (on) next.delete(item);
    else next.add(item);
    setRight(key, [...next].join(','));
  };

  const save = async () => {
    if (!account.name.trim() || !account.email.trim()) {
      Alert.alert('Account', 'Name and login (username, phone or email) are required.');
      return;
    }
    if ((isNew || password) && password.length < 6) {
      Alert.alert('Account', 'Password: at least 6 characters.');
      return;
    }
    if ((isNew || password) && password !== confirm) {
      Alert.alert('Account', 'The two passwords are not the same.');
      return;
    }
    // logins are matched in lower case on the server
    const body = { ...account, name: account.name.trim(), email: account.email.trim().toLowerCase() };
    body.expirationTime = null; // accounts stay live; expiry is set on each vehicle
    if (password) body.password = password;
    setSaving(true);
    try {
      const saved = isNew ? await apiJson('api/users', 'POST', body) : await apiJson(`api/users/${account.id}`, 'PUT', body);
      if (isNew && superior) {
        // the chosen customer (or dealer) gets the new account under them: they see its vehicles and can enter it
        await apiJson('api/xmart/dealer/sub-customer', 'POST', { parentId: superior, userId: saved.id }).catch((e) =>
          Alert.alert('Customer', `Account created, but putting it under the chosen customer failed: ${e.message || e}`),
        );
      }
      if (isNew) {
        setCreated({ id: saved.id, name: saved.name, login: saved.email, password });
      } else {
        setAccount(saved);
        setPassword('');
        setConfirm('');
        Alert.alert('Saved', `${saved.name} is updated.`);
      }
    } catch (e) {
      const text = String(e.message || e);
      Alert.alert('Save failed', /duplicate|unique/i.test(text) ? 'This login is already used by another account.' : text);
    } finally {
      setSaving(false);
    }
  };

  const permission = async (deviceId, add) => {
    try {
      await apiJson('api/permissions', add ? 'POST' : 'DELETE', { userId: Number(id), deviceId });
      loadLinked();
    } catch (e) {
      Alert.alert('Vehicles', String(e.message || e));
    }
  };

  // the vehicle's subscription: after this date it turns red and stops updating (other vehicles keep working)
  const saveExpiry = async () => {
    try {
      const device = await api(`api/devices/${expiryFor.id}`);
      await apiJson(`api/devices/${expiryFor.id}`, 'PUT', { ...device, expirationTime: expiryValue });
      setExpiryFor(null);
      loadLinked();
    } catch (e) {
      Alert.alert('Expiry', String(e.message || e));
    }
  };

  const remove = () =>
    Alert.alert('Delete account', `Delete ${account.name}? Their vehicles stay on the server and with you.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiJson(`api/users/${account.id}`, 'DELETE');
            router.back();
          } catch (e) {
            Alert.alert('Delete failed', String(e.message || e));
          }
        },
      },
    ]);

  const linkedIds = new Set(linked.map((d) => d.id));
  const available = (mine || Object.values(devices)).filter((d) => !linkedIds.has(d.id)).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? (dealerAccount ? 'New dealer' : 'New customer') : account.name }} />
      {created && <LoginShare created={created} onClose={() => router.replace(`/customer?id=${created.id}`)} />}

      <Card title={dealerAccount ? 'Dealer account' : 'Customer account'} subtitle={isNew ? 'Fields with * are required.' : undefined}>
        <Field label="Customer name *" value={account.name} onChangeText={(name) => set({ name })} placeholder="e.g. Ali Khan" />
        <Field
          label="Login account * (username, phone or email)"
          value={account.email}
          onChangeText={(email) => set({ email })}
          autoCapitalize="none"
          placeholder="ali.khan or 03001234567"
        />
        <Field
          label={isNew ? 'Password *' : 'New password (leave empty to keep)'}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          placeholder="At least 6 characters"
        />
        {(isNew || password) && (
          <Field
            label="Confirm password *"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            placeholder="Type the password again"
          />
        )}
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
          <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={6}>
            <Text style={{ color: colors.teal, fontWeight: '700' }}>{showPassword ? 'Hide password' : 'Show password'}</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const generated = makePassword();
              setPassword(generated);
              setConfirm(generated);
              setShowPassword(true);
            }}
            hitSlop={6}
          >
            <Text style={{ color: colors.teal, fontWeight: '700' }}>Generate password</Text>
          </Pressable>
        </View>
        {isNew && (
          <>
            <Text style={[ui.label, { marginTop: 14 }]}>Customer *</Text>
            <CustomerField me={user} customers={parents} value={superior} onChange={setSuperior} />
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 4 }}>
              The new account goes under this customer: they see its vehicles and can enter it.
            </Text>
          </>
        )}
        {makesDealers && (
          <>
            <Text style={[ui.label, { marginTop: 14 }]}>Customer type *</Text>
            <Chips
              options={[{ value: 'customer', label: 'Common user' }, { value: 'dealer', label: 'Dealer' }]}
              value={dealerAccount ? 'dealer' : 'customer'}
              onChange={(type) => setDealer(type === 'dealer')}
            />
          </>
        )}
        <Text style={[ui.label, { marginTop: 14 }]}>Status *</Text>
        <Chips
          options={[{ value: 'on', label: 'Enabled' }, { value: 'off', label: 'Disabled' }]}
          value={account.disabled ? 'off' : 'on'}
          onChange={(v) => set({ disabled: v === 'off' })}
        />
      </Card>

      <Card title="Other information">
        <Field label="Contact person" value={info('xm.contact')} onChangeText={(v) => setInfo('xm.contact', v)} placeholder="Name of the person to contact" />
        <Field label="Tel / Mobile" value={account.phone || ''} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" placeholder="03001234567" />
        <Field label="Email" value={info('xm.email')} onChangeText={(v) => setInfo('xm.email', v)} keyboardType="email-address" autoCapitalize="none" placeholder="name@example.com" />
        <Field label="Address" value={info('xm.address')} onChangeText={(v) => setInfo('xm.address', v)} placeholder="Street, city" />
        <Field
          label={`Remarks (${info('xm.remarks').length}/150)`}
          value={info('xm.remarks')}
          onChangeText={(v) => setInfo('xm.remarks', v.slice(0, 150))}
          multiline
          style={{ marginTop: 10 }}
          placeholder="Notes for yourself"
        />
      </Card>

      <Card title="Rights" subtitle={dealerAccount ? undefined : 'What this customer can see and do in the app and on the website.'}>
        <SwitchRow
          label={dealerAccount ? 'Alert SMS for this dealer and all their customers' : 'Alert SMS (SMS gateway)'}
          value={!rightsAttr['xm.rights.noSms']}
          onValueChange={(on) => setRight('xm.rights.noSms', on ? undefined : true)}
        />
        <SwitchRow
          label={dealerAccount ? 'WhatsApp alerts for this dealer and all their customers' : 'WhatsApp alerts'}
          value={!rightsAttr['xm.rights.noWhatsapp']}
          onValueChange={(on) => setRight('xm.rights.noWhatsapp', on ? undefined : true)}
        />
        {!dealerAccount && (
          <>
            <SwitchRow label="Can add trackers himself" value={account.deviceLimit !== 0} onValueChange={(on) => set({ deviceLimit: on ? -1 : 0 })} />
            <SwitchRow label="Can change vehicle settings (name, icon, numbers)" value={!account.deviceReadonly} onValueChange={(on) => set({ deviceReadonly: !on })} />
          </>
        )}
        <SwitchRow label="Can send commands" value={!account.limitCommands} onValueChange={(on) => set({ limitCommands: !on })} />
        {!dealerAccount && !account.limitCommands && (
          <View style={{ marginLeft: 12, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: colors.border }}>
            <SwitchRow label="Fuel cut / engine stop" value={!rightsAttr['xm.rights.noFuelCut']} onValueChange={(on) => setRight('xm.rights.noFuelCut', on ? undefined : true)} />
            {COMMAND_CATEGORIES.map((c) => (
              <SwitchRow
                key={c.key}
                label={c.label}
                value={!hiddenGroups.has(c.key)}
                onValueChange={(on) => setList('xm.rights.commandGroups', hiddenGroups, c.key, on)}
              />
            ))}
          </View>
        )}
        {!dealerAccount && (
          <>
            <Text style={[ui.label, { marginTop: 12 }]}>Shown in the customer's app</Text>
            <SwitchRow label="Playback, trips and reports" value={!account.disableReports && !hiddenFeatures.has('playback')} onValueChange={(on) => setPlayback(on)} />
            {APP_FEATURES.filter((f) => f.key !== 'playback').map((f) => (
              <SwitchRow key={f.key} label={f.label} value={!hiddenFeatures.has(f.key)} onValueChange={(on) => setList('xm.rights.hide', hiddenFeatures, f.key, on)} />
            ))}
          </>
        )}
        {makesDealers && !dealerAccount && (
          <SwitchRow label="Dealer (can create customer accounts)" value={false} onValueChange={(on) => setDealer(on)} />
        )}
      </Card>

      {dealerAccount && makesDealers && (
        <Card
          title="Dealer package"
          subtitle="This dealer can make customers, sub-customers and sub-dealers freely. All vehicles of the dealer and of everyone under them count towards the vehicle limit."
        >
          <Field
            label="Vehicle limit (total, -1 = no limit)"
            value={String(account.deviceLimit ?? -1)}
            onChangeText={(v) => set({ deviceLimit: Number(v.replace(/[^0-9-]/g, '')) || 0 })}
            keyboardType="numbers-and-punctuation"
            placeholder="500"
          />
          {quota && quota.limit > 0 && !admin ? (
            <Text style={ui.help}>{`Your own package: ${quota.used} of ${quota.limit} vehicles used.`}</Text>
          ) : null}
          <Field
            label="Customer accounts this dealer can create (-1 = no limit)"
            value={String(account.userLimit)}
            onChangeText={(v) => set({ userLimit: Number(v.replace(/[^0-9-]/g, '')) || -1 })}
            keyboardType="numbers-and-punctuation"
          />
          <SwitchRow
            label="Can create sub-dealers"
            value={Boolean(rightsAttr['xm.rights.subDealers'])}
            onValueChange={(on) => setRight('xm.rights.subDealers', on ? true : undefined)}
          />
          {canGiveSubCustomers(user) && (
            <SwitchRow
              label="Customers can have sub-customers"
              value={rightsAttr['xm.rights.subCustomers'] !== false}
              onValueChange={(on) => setRight('xm.rights.subCustomers', on ? undefined : false)}
            />
          )}
        </Card>
      )}

      <Button title={isNew ? 'Create account' : 'Save'} icon="check" loading={saving} onPress={save} />

      {!isNew && (
        <Card title={`Vehicles on this account (${linked.length})`} subtitle="The customer sees only these vehicles.">
          {linked.length === 0 && <Text style={ui.help}>No vehicles yet. Add one below, or send the customer a vehicle's link code.</Text>}
          {linked.map((d) => (
            <View key={d.id} style={ui.row}>
              <MaterialIcons name="directions-car" size={24} color={d.status === 'online' ? colors.moving : colors.inactive} />
              <View style={{ flex: 1 }}>
                <Text style={ui.rowTitle}>{d.name}</Text>
                <Text style={ui.rowSub}>{d.uniqueId}</Text>
                <Text style={[ui.rowSub, { color: expiryColor(d.expirationTime), fontWeight: '700' }]}>{expiryText(d.expirationTime)}</Text>
              </View>
              <Pressable hitSlop={10} style={{ marginRight: 14 }} onPress={() => { setExpiryFor(d); setExpiryValue(d.expirationTime || null); }}>
                <MaterialIcons name="event" size={22} color={colors.amber} />
              </Pressable>
              <Pressable hitSlop={10} onPress={() => permission(d.id, false)}>
                <MaterialIcons name="link-off" size={22} color={colors.offline} />
              </Pressable>
            </View>
          ))}
          {expiryFor && (
            <View style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: colors.subtle }}>
              <Text style={ui.rowTitle}>{`Expiry – ${expiryFor.name}`}</Text>
              <ExpiryPicker value={expiryValue} onChange={setExpiryValue} />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <Button title="Save expiry" icon="check" style={{ flex: 1 }} onPress={saveExpiry} />
                <Button title="Cancel" outline color={colors.muted} style={{ flex: 1 }} onPress={() => setExpiryFor(null)} />
              </View>
            </View>
          )}
          <Button title="Add a new tracker for this customer" icon="add-circle-outline" style={{ marginTop: 10 }} onPress={() => router.push(`/devices?add=1&customer=${id}`)} />
          <Button title={picking ? 'Close list' : 'Give one of my vehicles'} icon={picking ? 'expand-less' : 'add'} outline style={{ marginTop: 10 }} onPress={() => setPicking(!picking)} />
          {picking &&
            (available.length === 0 ? (
              <Text style={[ui.help, { marginTop: 8 }]}>All your vehicles are already on this account.</Text>
            ) : (
              available.map((d) => (
                <Pressable key={d.id} style={ui.row} onPress={() => permission(d.id, true)}>
                  <MaterialIcons name="add-circle-outline" size={24} color={colors.teal} />
                  <View style={{ flex: 1 }}>
                    <Text style={ui.rowTitle}>{d.name}</Text>
                    <Text style={ui.rowSub}>{d.uniqueId}</Text>
                  </View>
                </Pressable>
              ))
            ))}
        </Card>
      )}

      {!isNew && <Button title="Delete account" icon="delete-outline" color={colors.offline} onPress={remove} />}
    </ScrollView>
  );
}
