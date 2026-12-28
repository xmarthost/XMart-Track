// React Native Firebase is for the iPhone only (see plugins/withFirebaseIos.js): Android has its own Firebase
// messaging service for the voice alerts, which a second one would take messages from.
module.exports = {
  dependencies: {
    '@react-native-firebase/app': { platforms: { android: null } },
    '@react-native-firebase/messaging': { platforms: { android: null } },
  },
};
