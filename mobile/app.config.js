// XMart Track mobile app configuration.
// GOOGLE_MAPS_API_KEY: Google key used for street addresses (Geocoding API); a GitHub secret overrides the built-in test key.
// Maps are drawn by MapLibre (Google or free tiles), not the Google Maps Android SDK.
// XMART_SERVER: server address used by default on the login screen.
const fs = require('fs');
const path = require('path');
// one version number for server, web and apps (VERSION at the repository root), e.g. 2.0.0
const appVersion = (() => {
  try {
    return fs.readFileSync(path.join(__dirname, '..', 'VERSION'), 'utf8').trim();
  } catch {
    return '1.0.0';
  }
})();
const googleKey = process.env.GOOGLE_MAPS_API_KEY || 'AIzaSyB5JIXYxqF_yZdrzLBSIHxqJO4tu9c1fOk';
// XMART_STORE=play builds the Google Play version: Play updates the app itself, so the GitHub
// self-update and the permissions Play restricts are left out.
const playStore = process.env.XMART_STORE === 'play';
const androidPermissions = playStore
  ? ['POST_NOTIFICATIONS', 'VIBRATE', 'RECEIVE_BOOT_COMPLETED', 'WAKE_LOCK']
  : ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS', 'VIBRATE', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'RECEIVE_BOOT_COMPLETED', 'WAKE_LOCK', 'REQUEST_INSTALL_PACKAGES'];

// XMART_BRAND=<folder in brands/> builds a dealer's own Android app from the same code: own name, package,
// icons and colours, same server and accounts (see brands/README.md). Not set: the XMart Track app.
const brandId = (process.env.XMART_BRAND || '').trim();
const brand = (() => {
  if (!brandId) return null;
  if (!/^[a-z0-9-]+$/.test(brandId)) throw new Error(`XMART_BRAND "${brandId}": use lowercase letters, digits and -`);
  const file = path.join(__dirname, 'brands', brandId, 'brand.json');
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const key of ['name', 'androidPackage']) {
    if (!value[key]) throw new Error(`${file}: "${key}" is missing`);
  }
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(value.androidPackage)) {
    throw new Error(`${file}: androidPackage "${value.androidPackage}" is not a valid package name`);
  }
  return value;
})();

module.exports = {
  expo: {
    name: brand ? brand.name : 'XMart Track',
    slug: 'xmart-track',
    scheme: brand ? brand.scheme || brandId.replace(/-/g, '') : 'xmarttrack',
    version: appVersion,
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    backgroundColor: '#F4F8FD',
    ios: {
      bundleIdentifier: 'site.xmarttrack.app',
      // Apple team (App Store workflow secret); signs the app and its voice sound extension
      ...(process.env.APPLE_TEAM_ID ? { appleTeamId: process.env.APPLE_TEAM_ID } : {}),
      buildNumber: String(process.env.APP_VERSION_CODE || 1),
      supportsTablet: false,
      infoPlist: {
        NSLocationWhenInUseUsageDescription: 'Shows your position on the map next to your vehicles.',
        ITSAppUsesNonExemptEncryption: false,
      },
      // Firebase project for iPhone push (APNs key is in Firebase); same project as Android
      googleServicesFile: './GoogleService-Info.plist',
      entitlements: {
        // the voice sound extension saves the AI voice where the notification can play it (shared folder)
        'com.apple.security.application-groups': ['group.site.xmarttrack.app'],
      },
    },
    android: {
      package: brand ? brand.androidPackage : 'site.xmarttrack.app',
      versionCode: Number(process.env.APP_VERSION_CODE || 1),
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        // white like other apps where the phone shows square icons; round phones show only the tile
        backgroundColor: '#FFFFFF',
      },
      permissions: androidPermissions,
      ...(playStore
        ? { blockedPermissions: ['android.permission.REQUEST_INSTALL_PACKAGES', 'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_BACKGROUND_LOCATION', 'android.permission.SYSTEM_ALERT_WINDOW'] }
        : {}),
      // Firebase project for push notifications (server sends through Firebase Cloud Messaging)
      // a dealer app needs its package added to the same Firebase project (then this file lists it too)
      googleServicesFile:
        brand && fs.existsSync(path.join(__dirname, 'brands', brandId, 'google-services.json'))
          ? `./brands/${brandId}/google-services.json`
          : './google-services.json',
    },
    plugins: [
      'expo-router',
      [
        'expo-build-properties',
        {
          // R8 strips classes that WorkManager/Room create by reflection and the app
          // crashes on start; the size saving is not worth it for this app.
          android: {
            enableMinifyInReleaseBuilds: false,
            enableShrinkResourcesInReleaseBuilds: false,
          },
          // React Native Firebase (iPhone push) gets Firebase through Swift packages, which need this
          ios: {
            useFrameworks: 'dynamic',
          },
        },
      ],
      'expo-secure-store',
      // scanning the IMEI code printed on a tracker (Transfer Device)
      ['expo-camera', { cameraPermission: 'The camera scans the IMEI code printed on a tracker.', recordAudioAndroid: false }],
      [
        'expo-splash-screen',
        {
          backgroundColor: brand?.splashColor || '#0A4A55',
          image: './assets/splash-icon.png',
          // the logo sits in the middle 54% so Android 12+ (round splash area) shows all of it
          imageWidth: 260,
        },
      ],
      '@maplibre/maplibre-react-native',
      [
        'expo-notifications',
        {
          icon: './assets/notification-icon.png',
          color: brand?.notificationColor || '#007080',
          defaultChannel: 'xm_alerts',
          // App Store / TestFlight push (Firebase sends through Apple's production servers)
          mode: 'production',
          enableBackgroundRemoteNotifications: true,
        },
      ],
      // iPhone push through Firebase (iOS parts only)
      './plugins/withFirebaseIos',
      // iPhone extension that plays the AI voice as the notification sound (targets/voice-sound)
      '@bacons/apple-targets',
      // voice alerts: the phone speaks overspeed, geofence, engine and alarm alerts (Me -> Voice alerts)
      './plugins/withVoiceAlerts',
    ],
    extra: {
      server: process.env.XMART_SERVER || brand?.server || 'https://xmarttrack.site',
      // the app's name, update channel and APK name (src/state/brand.js)
      brand: brand
        ? {
            id: brandId,
            name: brand.name,
            updateRelease: brand.updateRelease === undefined
              ? `https://github.com/xmarthost/XMart-Track/releases/download/brand-${brandId}-latest`
              : brand.updateRelease,
            apkName: `${brand.apkName || brandId}.apk`,
          }
        : { id: 'xmart' },
      googleKey,
      store: playStore ? 'play' : 'github',
    },
  },
};
