import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as IntentLauncher from 'expo-intent-launcher';
import { MaterialIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { colors } from '../state/status';
import { notificationSetupStatus } from '../state/push';
import { Button, Card, ui, useContentStyle } from '../components/ui';

const PACKAGE = Constants.expoConfig?.android?.package || 'site.xmarttrack.app';

const open = async (action, params) => {
  try {
    await IntentLauncher.startActivityAsync(action, params);
    return true;
  } catch {
    return false;
  }
};

// Steps that let alerts arrive with sound while the app is closed (Android cannot turn these on
// for an app; each button opens the right settings page).
export default function NotificationSetup() {
  const contentStyle = useContentStyle();
  const [status, setStatus] = useState({ permission: false, battery: false });

  const refresh = useCallback(() => {
    notificationSetupStatus().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    // re-check when the user comes back from a settings page
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => subscription.remove();
  }, [refresh]);

  const allowNotifications = async () => {
    const { status: result, canAskAgain } = await Notifications.requestPermissionsAsync();
    if (result !== 'granted' && !canAskAgain) {
      await open(IntentLauncher.ActivityAction.APP_NOTIFICATION_SETTINGS, {
        extra: { 'android.provider.extra.APP_PACKAGE': PACKAGE },
      });
    }
    refresh();
  };

  const noBatteryLimits = async () => {
    // the Play version has no permission for the direct request: open the battery settings list
    if (Constants.expoConfig?.extra?.store === 'play') {
      await open(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
      return;
    }
    const ok = await open(IntentLauncher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, {
      data: `package:${PACKAGE}`,
    });
    if (!ok) await open(IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  };

  const autostart = async () => {
    // Xiaomi / Redmi / POCO autostart screen; other phones: app info page
    const ok = await open('android.intent.action.MAIN', {
      packageName: 'com.miui.securitycenter',
      className: 'com.miui.permcenter.autostart.AutoStartManagementActivity',
    });
    if (!ok) Linking.openSettings();
  };

  const Step = ({ number, title, text, done, action, buttonTitle, unknown }) => (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: done ? colors.moving : unknown ? colors.amber : colors.offline,
          }}
        >
          {done ? (
            <MaterialIcons name="check" size={18} color="#FFF" />
          ) : (
            <Text style={{ color: '#FFF', fontWeight: '800' }}>{number}</Text>
          )}
        </View>
        <Text style={[ui.cardTitle, { flex: 1 }]}>{title}</Text>
        <Text style={{ fontWeight: '700', color: done ? colors.moving : unknown ? colors.amber : colors.offline }}>
          {done ? 'Done' : unknown ? 'Check' : 'Needed'}
        </Text>
      </View>
      <Text style={[ui.cardSubtitle, { marginTop: 8 }]}>{text}</Text>
      {!done && <Button title={buttonTitle} icon="open-in-new" style={{ marginTop: 12 }} onPress={action} />}
    </Card>
  );

  return (
    <ScrollView style={ui.screen} contentContainerStyle={contentStyle}>
      <Text style={{ color: colors.muted, textAlign: 'center' }}>
        Complete these steps so that ignition, alarm and geofence alerts arrive with sound even when XMart Track is closed.
      </Text>
      <Step
        number={1}
        title="Allow notifications"
        text="Lets XMart Track show alerts with sound."
        done={status.permission}
        action={allowNotifications}
        buttonTitle="Allow notifications"
      />
      <Step
        number={2}
        title="Battery usage: Unrestricted"
        text="Stops the phone from holding back alerts while the app is closed. Choose Allow, Unrestricted or No restrictions."
        done={status.battery}
        action={noBatteryLimits}
        buttonTitle="Open battery settings"
      />
      <Step
        number={3}
        title="Auto-start"
        text="Some phones (for example Xiaomi, Redmi, POCO, Oppo and Vivo) stop apps from starting in the background. Turn on Auto-start for XMart Track so alerts keep arriving. Android cannot report this setting, so please check it once."
        unknown
        action={autostart}
        buttonTitle="Open auto-start settings"
      />
    </ScrollView>
  );
}
