import { Text } from 'react-native';
import { formatDateTime } from '../state/status';

// shown on an expired vehicle: tracking is paused until the dealer renews it
export default function ExpiredNote({ device, style }) {
  return (
    <Text style={[{ marginTop: 6, padding: 8, borderRadius: 8, backgroundColor: '#FEE2E2', color: '#B91C1C', fontWeight: '700', fontSize: 12.5, overflow: 'hidden' }, style]}>
      {`Subscription expired on ${formatDateTime(device.expirationTime, false).slice(0, 10)}. Tracking is paused – contact your dealer to renew.`}
    </Text>
  );
}
