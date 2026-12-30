import { Alert, Platform } from 'react-native';
import * as Battery from 'expo-battery';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { apiJson } from '../api/server';
import { logInfo, logWarn } from './log';
import { loadAlertCars, loadVoiceCars } from './snapshot';

// Channel the server's Firebase messages use ("xm_alerts"): loud, vibrating, shown as a pop-up.
export const CHANNEL_ID = 'xm_alerts';
const TOKENS = 'notificationTokens';

// Notifications that arrive while the app is open are shown too, with sound. An iPhone voice alert is not: the
// open app shows its own banner and speaks it (EventBanner), so it would be heard twice.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const voice = Platform.OS === 'ios' && notification?.request?.content?.data?.xmVoice === '1';
    return {
      shouldShowBanner: !voice,
      shouldShowList: true,
      shouldPlaySound: !voice,
      shouldSetBadge: false,
    };
  },
});

// iPhone: the Firebase token (React Native Firebase, iOS only). Expo's own token on iOS is Apple's raw token,
// which the server's Firebase cannot use.
async function iosFirebaseToken() {
  // eslint-disable-next-line global-require
  const messaging = require('@react-native-firebase/messaging');
  const instance = messaging.getMessaging();
  if (!messaging.isDeviceRegisteredForRemoteMessages(instance)) {
    await messaging.registerDeviceForRemoteMessages(instance);
  }
  return messaging.getToken(instance);
}

// what the server needs to know about this phone: road = speaks road alerts; on an iPhone also the vehicles
// chosen under Voice alerts -> My vehicles, because a closed iPhone app cannot choose by itself
// alertCars: the vehicles whose push notifications this phone gets (Notification Settings; [] = all)
async function pushBody(token, user) {
  const alertCars = (user?.id ? await loadAlertCars(user.id) : null) || [];
  if (Platform.OS !== 'ios') return { token, road: true, alertCars };
  const cars = user?.id ? await loadVoiceCars(user.id) : null;
  return { token, road: true, ios: true, cars, alertCars };
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Vehicle alerts',
    description: 'ACC on/off, alarms, overspeed and geofence alerts',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 400, 200, 400],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    showBadge: true,
  });
}

const splitTokens = (value) => (value || '').split(/[,\s]+/).filter(Boolean);

let currentToken = null;
let refreshWatched = false;

// Asks for permission, gets this phone's Firebase token and stores it on the user, where the
// server's Firebase notificator reads it. Returns the updated user (or null when nothing changed).
export async function registerPush(user) {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  try {
    await ensureChannel();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== 'granted') {
      logWarn('push', 'notification permission not granted');
      return null;
    }
    const token = Platform.OS === 'ios'
      ? await iosFirebaseToken()
      : (await Notifications.getDevicePushTokenAsync()).data;
    if (!token) return null;
    if (Platform.OS === 'ios' && !refreshWatched) {
      // Firebase can give the iPhone a new token; the server must have the new one
      refreshWatched = true;
      // eslint-disable-next-line global-require
      const messaging = require('@react-native-firebase/messaging');
      messaging.onTokenRefresh(messaging.getMessaging(), (fresh) => {
        currentToken = fresh;
        pushBody(fresh, user).then((body) => apiJson('api/xmart/account/push', 'POST', body)).catch(() => {});
      });
    }
    currentToken = token;
    // the server gives this phone's token to the person who signed in and takes it off every other
    // account (a phone that was inside a customer's account must not keep ringing with their alerts)
    try {
      // road: this app speaks road alerts (cameras, motorway...). Apps without it (e.g. an older Play Store
      // version) never send it, so the server does not send them road alerts.
      const updated = await apiJson('api/xmart/account/push', 'POST', await pushBody(token, user));
      logInfo('push', 'token registered');
      return updated?.id === user.id ? updated : null;
    } catch (error) {
      if (error?.status !== 404) throw error;
    }
    // older server without that route
    const tokens = splitTokens(user.attributes?.[TOKENS]);
    if (tokens.includes(token)) {
      logInfo('push', 'token already registered');
      return null;
    }
    const attributes = { ...user.attributes, [TOKENS]: [...tokens, token].join(',') };
    const updated = await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes });
    logInfo('push', 'token registered');
    return updated;
  } catch (error) {
    logWarn('push', 'registration failed', error);
    return null;
  }
}

// Notification Settings -> Vehicles on this phone changed: the server learns which vehicles' notifications this
// phone gets. Throws when the server could not be told (the screen then says "not saved").
export async function syncAlertCars(user) {
  if (!user) return;
  if (!currentToken) throw new Error('This phone is not registered for notifications yet');
  await apiJson('api/xmart/account/push', 'POST', await pushBody(currentToken, user));
}

// iPhone: after Voice alerts -> My vehicles changed, the server learns which vehicles this phone hears.
export async function syncVoiceCars(user) {
  if (Platform.OS !== 'ios' || !currentToken || !user) return;
  try {
    await apiJson('api/xmart/account/push', 'POST', await pushBody(currentToken, user));
  } catch (error) {
    logWarn('push', 'vehicles for voice not sent', error);
  }
}

// On logout this phone stops receiving the user's alerts.
export async function unregisterPush(user) {
  if (!user || !currentToken) return;
  try {
    const tokens = splitTokens(user.attributes?.[TOKENS]).filter((t) => t !== currentToken);
    const attributes = { ...user.attributes };
    if (tokens.length) attributes[TOKENS] = tokens.join(',');
    else delete attributes[TOKENS];
    await apiJson(`api/users/${user.id}`, 'PUT', { ...user, attributes });
  } catch (error) {
    logWarn('push', 'unregister failed', error);
  }
}

export async function notificationSetupStatus() {
  const permission = (await Notifications.getPermissionsAsync()).status === 'granted';
  let battery = true;
  if (Platform.OS === 'android') {
    try {
      battery = !(await Battery.isBatteryOptimizationEnabledAsync());
    } catch {
      battery = true;
    }
  }
  return { permission, battery };
}

// After sign-in, once per install: point to the setup screen when alerts could be held back.
export async function promptSetupOnce() {
  if (Platform.OS !== 'android') return; // the setup screen is for Android battery and autostart settings
  try {
    if (await SecureStore.getItemAsync('xm_setup_prompted')) return;
    const { permission, battery } = await notificationSetupStatus();
    if (permission && battery) return;
    await SecureStore.setItemAsync('xm_setup_prompted', '1');
    Alert.alert(
      'Alerts when the app is closed',
      'Two quick settings make ACC and alarm alerts ring even when XMart Track is closed.',
      [
        { text: 'Later', style: 'cancel' },
        { text: 'Set up', onPress: () => router.push('/notification-setup') },
      ],
    );
  } catch {
    // ask again next time
  }
}

// Tapping a notification opens that vehicle on the map.
export function handleNotificationTaps(setSelectedId) {
  const open = (response) => {
    try {
      const raw = response?.notification?.request?.content?.data?.event;
      const event = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (event?.deviceId) {
        setSelectedId(event.deviceId);
        router.navigate('/(tabs)');
      }
    } catch {
      // not a vehicle alert
    }
  };
  Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  return () => subscription.remove();
}
