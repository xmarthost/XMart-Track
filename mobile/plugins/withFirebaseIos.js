// Firebase on the iPhone only: the iPhone gets a Firebase token (React Native Firebase messaging) so the server
// sends its alerts the same way as to Android. Android keeps its own Firebase setup (google-services.json and
// XmVoiceMessagingService in withVoiceAlerts), so only the iOS parts of the React Native Firebase plugins run here
// (react-native.config.js keeps their Android code out of the APK).
const { withPlugins } = require('@expo/config-plugins');
const path = require('path');

// the package's "exports" do not list the iOS plugin parts, so they are loaded by file
const firebaseApp = path.dirname(require.resolve('@react-native-firebase/app/package.json'));
const {
  withFirebaseAppDelegate,
  withIosGoogleServicesFile,
  withIosDisableSPM,
} = require(path.join(firebaseApp, 'plugin/build/ios'));

module.exports = (config) => withPlugins(config, [
  withFirebaseAppDelegate,
  withIosGoogleServicesFile,
  [withIosDisableSPM, {}],
]);
