// Notification Service Extension: before an iPhone shows a voice alert, it downloads the AI voice (WAV made by
// the server) and makes it the notification's sound, so the iPhone speaks the alert even when the app is closed.
/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'notification-service',
  name: 'VoiceSound',
  bundleIdentifier: '.voicesound',
  deploymentTarget: '16.4',
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
});
