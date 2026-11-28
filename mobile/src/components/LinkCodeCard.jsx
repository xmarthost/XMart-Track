import { useEffect, useState } from 'react';
import { Alert, Share, Text } from 'react-native';
import { api } from '../api/server';
import { colors } from '../state/status';
import { Button, Card, Code, ui } from './ui';

// Dealer / admin: the code a customer enters in the app (Link a tracker) to add this vehicle
// to their own account.
export default function LinkCodeCard({ device }) {
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`api/xmart/link/code/${device.id}`).then((r) => setCode(r.code)).catch(() => setCode(''));
  }, [device.id]);

  const share = () =>
    Share.share({
      message:
        `XMart Track – add your vehicle "${device.name}"\n` +
        `1. Install XMart Track and sign in (or create an account)\n` +
        `2. Me → Link a tracker\n` +
        `IMEI: ${device.uniqueId}\nLink code: ${code}`,
    });

  const renew = () =>
    Alert.alert('New link code', 'The old code stops working. Customers who already linked this vehicle keep it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New code',
        onPress: async () => {
          setBusy(true);
          try {
            const r = await api(`api/xmart/link/code/${device.id}`, { method: 'POST' });
            setCode(r.code);
          } catch (e) {
            Alert.alert('Link code', String(e.message || e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <Card title="Customer link code" subtitle="Give the IMEI and this code to the customer. They add the vehicle to their own account in the app (Me → Link a tracker).">
      <Text style={[ui.label, { marginTop: 8 }]}>IMEI</Text>
      <Code>{device.uniqueId}</Code>
      <Text style={[ui.label, { marginTop: 8 }]}>Link code</Text>
      <Code>{code === null ? '…' : code || 'Update the server to use link codes'}</Code>
      {code ? (
        <>
          <Button title="Share with customer" icon="share" style={{ marginTop: 10 }} onPress={share} />
          <Button title="Make a new code" icon="autorenew" outline color={colors.muted} loading={busy} style={{ marginTop: 8 }} onPress={renew} />
        </>
      ) : null}
    </Card>
  );
}
