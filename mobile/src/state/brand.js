import Constants from 'expo-constants';

// The app's brand. XMart Track by default; a dealer's own app (built with XMART_BRAND, see brands/README.md)
// has its own name and update channel but the same server and the same accounts.
const extra = Constants.expoConfig?.extra?.brand || {};

export const brand = {
  id: extra.id || 'xmart',
  name: extra.name || 'XMart Track',
  // GitHub release with update.json and the APK; null: this app does not update itself from GitHub
  updateRelease:
    extra.updateRelease === undefined
      ? 'https://github.com/xmarthost/XMart-Track/releases/download/android-latest'
      : extra.updateRelease,
  apkName: extra.apkName || 'XMartTrack.apk',
};

export const isDealerBrand = brand.id !== 'xmart';
