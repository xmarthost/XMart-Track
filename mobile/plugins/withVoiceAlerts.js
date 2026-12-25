// XMart voice alerts (Android): adds XmVoiceMessagingService, which speaks the server's voice messages and
// hands every other Firebase message to expo-notifications, in place of Expo's own messaging service.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withAppBuildGradle, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const SERVICE = 'site.xmarttrack.app.XmVoiceMessagingService';
const EXPO_SERVICE = 'expo.modules.notifications.service.ExpoFirebaseMessagingService';

const withService = (config) =>
  withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.service = (app.service || []).filter((s) => ![SERVICE, EXPO_SERVICE].includes(s.$['android:name']));
    // Expo's service out, ours (a subclass of it) in
    app.service.push({ $: { 'android:name': EXPO_SERVICE, 'tools:node': 'remove' } });
    app.service.push({
      $: { 'android:name': SERVICE, 'android:exported': 'false' },
      'intent-filter': [{ $: { 'android:priority': '1' }, action: [{ $: { 'android:name': 'com.google.firebase.MESSAGING_EVENT' } }] }],
    });
    return cfg;
  });

const withSource = (config) =>
  withDangerousMod(config, [
    'android',
    async (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'java', 'site', 'xmarttrack', 'app');
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(path.join(__dirname, 'voice', 'XmVoiceMessagingService.kt'), path.join(dir, 'XmVoiceMessagingService.kt'));
      return cfg;
    },
  ]);

// the service uses Firebase messaging classes directly (expo-notifications keeps them to itself)
// expo-notifications comes prebuilt (local maven repo in its package), not as a gradle project
const notificationsVersion = () => require('expo-notifications/package.json').version;

const withFirebase = (config) =>
  withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes('firebase-messaging')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        "dependencies {\n    implementation 'com.google.firebase:firebase-messaging:25.0.1'\n" +
          `    implementation 'host.exp.exponent:expo.modules.notifications:${notificationsVersion()}'`,
      );
    }
    return cfg;
  });

module.exports = (config) => withFirebase(withSource(withService(config)));
