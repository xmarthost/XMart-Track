import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, ScrollView, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as IntentLauncher from 'expo-intent-launcher';
import { MaterialIcons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { colors } from '../state/status';
import { notificationSetupStatus } from '../state/push';
import { loadPrefs, savePrefs } from '../state/snapshot';
import { Button, Card, ui, useContentStyle } from '../components/ui';
import VoiceCars from '../components/VoiceCars';
import { useApp } from '../state/AppState';

const PACKAGE = Constants.expoConfig?.android?.package || 'site.xmarttrack.app';

// auto-start / background pages of each phone brand (Android has no common page and cannot report the setting)
const AUTOSTART = [
  ['com.miui.securitycenter', 'com.miui.permcenter.autostart.AutoStartManagementActivity'],
  ['com.coloros.safecenter', 'com.coloros.safecenter.permission.startup.StartupAppListActivity'],
  ['com.coloros.safecenter', 'com.coloros.safecenter.startupapp.StartupAppListActivity'],
  ['com.oppo.safe', 'com.oppo.safe.permission.startup.StartupAppListActivity'],
  ['com.vivo.permissionmanager', 'com.vivo.permissionmanager.activity.BgStartUpManagerActivity'],
  ['com.iqoo.secure', 'com.iqoo.secure.ui.phoneoptimize.BgStartUpManager'],
  ['com.huawei.systemmanager', 'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity'],
  ['com.huawei.systemmanager', 'com.huawei.systemmanager.optimize.process.ProtectActivity'],
  ['com.hihonor.systemmanager', 'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity'],
  ['com.oneplus.security', 'com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity'],
  ['com.transsion.phonemaster', 'com.cyin.himgr.autostart.AutoStartActivity'],
  ['com.asus.mobilemanager', 'com.asus.mobilemanager.autostart.AutoStartActivity'],
  ['com.letv.android.letvsafe', 'com.letv.android.letvsafe.AutobootManageActivity'],
];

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
  const { user, devices } = useApp();
  const [status, setStatus] = useState({ permission: false, battery: false });
  // Android cannot tell whether auto-start is on: the user confirms it once after visiting the page
  const [autostartDone, setAutostartDone] = useState(false);
  const askAutostart = useRef(false);
  useEffect(() => {
    loadPrefs().then((p) => setAutostartDone(Boolean(p.autostartDone)));
  }, []);

  const refresh = useCallback(() => {
    notificationSetupStatus().then(setStatus).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    // re-check when the user comes back from a settings page
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      refresh();
      if (askAutostart.current) {
        askAutostart.current = false;
        Alert.alert('Auto-start', 'Did you switch on Auto-start (or "Allow background activity") for XMart Track?', [
          { text: 'Not yet', style: 'cancel' },
          {
            text: 'Yes, it is on',
            onPress: () => {
              setAutostartDone(true);
              savePrefs({ autostartDone: true });
            },
          },
        ]);
      }
    });
    return () => subscription.remove();
  }, [refresh]);

  const allowNotifications = async () => {
    const { status: result, canAskAgain } = await Notifications.requestPermissionsAsync();
    if (result !== 'granted' && !canAskAgain && Platform.OS === 'ios') {
      await Linking.openSettings();
    } else if (result !== 'granted' && !canAskAgain) {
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
    askAutostart.current = true;
    // the brand's own auto-start page; when none opens: the app's info page (Battery → Allow background activity)
    const brand = String(Platform.constants?.Manufacturer || '').toLowerCase();
    const first = AUTOSTART.filter(([pkg]) => pkg.includes(brand.slice(0, 4)));
    for (const [packageName, className] of [...first, ...AUTOSTART]) {
      // eslint-disable-next-line no-await-in-loop
      if (await open('android.intent.action.MAIN', { packageName, className })) return;
    }
    const ok = await open(IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS, { data: `package:${PACKAGE}` });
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
      {/* family members sharing one login: each phone chooses the cars whose notifications it gets */}
      {user && Object.keys(devices || {}).length > 1 ? <VoiceCars kind="alerts" user={user} devices={devices} /> : null}
      <Text style={{ color: colors.muted, textAlign: 'center' }}>
        {Platform.OS === 'android'
          ? 'Complete these steps so that ignition, alarm and geofence alerts arrive with sound even when XMart Track is closed.'
          : 'Allow notifications so that ignition, alarm and geofence alerts arrive with sound.'}
      </Text>
      <Step
        number={1}
        title="Allow notifications"
        text="Lets XMart Track show alerts with sound."
        done={status.permission}
        action={allowNotifications}
        buttonTitle="Allow notifications"
      />
      {Platform.OS === 'android' ? (
        <>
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
        text="Some phones (Xiaomi, Redmi, POCO, Oppo, Realme, Vivo, Infinix, Tecno, Huawei) stop apps from starting in the background. The button opens your phone's own page: switch XMart Track ON there (or Battery → Allow background activity), then come back and confirm."
        done={autostartDone}
        unknown
        action={autostart}
        buttonTitle="Open auto-start settings"
      />
        </>
      ) : null}
    </ScrollView>
  );
}
