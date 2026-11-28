import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { api, apiJson } from '../api/server';
import { useApp } from '../state/AppState';
import { colors } from '../state/status';
import { Button, Card, Field, ui, useContentStyle } from '../components/ui';

// A customer adds a tracker to their own account: IMEI (printed on the tracker) + the link code
// from the dealer. When the server allows it, a tracker that is not on the server yet needs only the IMEI.
export default function LinkTracker() {
  const contentStyle = useContentStyle();
  const { refresh } = useApp();
  const [imei, setImei] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [selfLink, setSelfLink] = useState(false);

  useEffect(() => {
    api('api/server').then((s) => setSelfLink(Boolean(s.attributes?.['xm.selfLink']))).catch(() => {});
  }, []);

  const submit = async () => {
    setBusy(true);
    try {
      const device = await apiJson('api/xmart/link', 'POST', { uniqueId: imei.trim(), code: code.trim(), name: name.trim() });
      await refresh().catch(() => {});
      Alert.alert('Tracker linked', `${device.name} is now on your account.`, [
        { text: 'Open settings', onPress: () => router.replace(`/devices?id=${device.id}`) },
        { text: 'Done', onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert('Could not link', String(error.message || error).replace(/^HTTP \d+$/, 'Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
      <Card title="Link a tracker" subtitle="Add your vehicle's tracker to this account.">
        <Field label="Tracker IMEI / ID" value={imei} onChangeText={setImei} keyboardType="number-pad" placeholder="Printed on the tracker label" />
        <Field label="Link code (from your dealer)" value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="6 digits" maxLength={6} />
        <Field label="Vehicle name (optional)" value={name} onChangeText={setName} placeholder="e.g. LEA-19-961" />
        <Text style={[ui.help, { marginTop: 8 }]}>
          {selfLink
            ? 'Bought the tracker yourself? Leave the link code empty: a tracker that is not on the server yet is added with its IMEI only.'
            : 'The dealer who installed the tracker gives you the link code.'}
        </Text>
      </Card>
      <Button title="Link tracker" icon="add-link" loading={busy} disabled={imei.trim().length < 6 || (!selfLink && code.trim().length < 6)} onPress={submit} />
      <Button title="Cancel" outline color={colors.muted} onPress={() => router.back()} />
    </ScrollView>
  );
}
