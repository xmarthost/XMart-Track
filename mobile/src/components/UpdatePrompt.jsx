import { useEffect, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { MaterialIcons } from '@expo/vector-icons';
import { colors } from '../state/status';
import { logInfo, logWarn } from '../state/log';
import { brand } from '../state/brand';
import { Button } from './ui';

// Every APK build publishes update.json and XMartTrack.apk on the "android-latest" GitHub release
// (a dealer's own app: its own release, see brands/README.md).
const RELEASE = brand.updateRelease;
const INSTALL_FLAGS = 0x10000000 | 0x00000001; // FLAG_ACTIVITY_NEW_TASK | FLAG_GRANT_READ_URI_PERMISSION

const currentBuild = () => Number(Constants.expoConfig?.android?.versionCode || 0);

// plain text only: no links, no technical trailer lines
const cleanNotes = (notes) =>
  (Array.isArray(notes) ? notes : [])
    .map((line) => String(line).replace(/https?:\/\/\S+/g, '').trim())
    .filter((line) => line && !/^(co-authored-by|claude-session|signed-off-by)/i.test(line))
    .slice(0, 8);

const fetchUpdate = async () => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${RELEASE}/update.json?t=${Date.now()}`, {
      signal: controller.signal,
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!response.ok) return null;
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

// ---- Google Play / App Store versions: the store itself says whether a newer version is live ----

// 1.2.10 > 1.2.9
export const newerVersion = (latest, installed) => {
  const a = String(latest || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const b = String(installed || '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
};

// "Later": the same version is not offered again for 2 days (a newer one is offered at once)
const LATER_FILE = `${FileSystem.documentDirectory || ''}update-later.json`;
const LATER_MS = 2 * 24 * 60 * 60 * 1000;
export const snoozed = (later, key, now = Date.now()) => Boolean(later && later.key === key && now < later.until);
const readLater = async () => {
  try {
    if (!FileSystem.documentDirectory) return null;
    return JSON.parse(await FileSystem.readAsStringAsync(LATER_FILE));
  } catch {
    return null;
  }
};
const saveLater = (key) =>
  FileSystem.documentDirectory
    ? FileSystem.writeAsStringAsync(LATER_FILE, JSON.stringify({ key, until: Date.now() + LATER_MS })).catch(() => {})
    : Promise.resolve();

// Google Play: the In-App Updates API (modules/xm-store-update) answers for this very phone, so the
// popup appears only once Play really offers the new version (after review and rollout)
const checkPlay = async () => {
  const play = requireOptionalNativeModule('XmStoreUpdate');
  if (!play) return null;
  const info = await play.check();
  logInfo('update', `Play: installed build ${currentBuild()}, Play ${info?.available ? info.versionCode : 'no update'}`);
  if (!info?.available || Number(info.versionCode) <= currentBuild()) return null;
  const pkg = Constants.expoConfig?.android?.package;
  return {
    store: 'play',
    key: `play-${info.versionCode}`,
    versionCode: Number(info.versionCode),
    urls: [`market://details?id=${pkg}`, `https://play.google.com/store/apps/details?id=${pkg}`],
  };
};

// App Store: Apple's public lookup gives the version that is live in the store
const checkAppStore = async () => {
  const bundle = Constants.expoConfig?.ios?.bundleIdentifier;
  const installed = Constants.expoConfig?.version;
  if (!bundle || !installed) return null;
  const response = await fetch(`https://itunes.apple.com/lookup?bundleId=${bundle}&country=pk&t=${Date.now()}`);
  if (!response.ok) return null;
  const app = (await response.json())?.results?.[0];
  logInfo('update', `App Store: installed ${installed}, store ${app?.version || 'not listed'}`);
  if (!app?.version || !newerVersion(app.version, installed)) return null;
  return {
    store: 'appstore',
    key: `ios-${app.version}`,
    versionName: app.version,
    notes: String(app.releaseNotes || '').split('\n'),
    urls: [`itms-apps://apps.apple.com/app/id${app.trackId}`, app.trackViewUrl].filter(Boolean),
  };
};

// The GitHub APK: update.json of the latest build
const checkGithub = async () => {
  if (!RELEASE) return null; // this app has no GitHub update channel
  const info = await fetchUpdate();
  const build = Number(info?.versionCode || 0);
  logInfo('update', `installed build ${currentBuild()}, latest ${build || 'unknown'}`);
  if (!(build > currentBuild() && currentBuild() > 0)) return null;
  return { ...info, store: 'github', key: `apk-${build}`, versionCode: build };
};

const openStore = async (urls) => {
  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // try the next address (e.g. the web page when the store app is missing)
    }
  }
  return false;
};

// When the app opens: is a newer version out? The Google Play app asks Google Play, the iPhone app the App
// Store and the GitHub APK its update.json; "Update now" opens the store page (or downloads the APK).
// Shown once per app start, never after the update (the installed version is then the newest) and not
// again for 2 days after "Later".
export default function UpdatePrompt() {
  const [update, setUpdate] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const check =
      Platform.OS === 'ios'
        ? checkAppStore
        : Platform.OS !== 'android'
          ? null
          : Constants.expoConfig?.extra?.store === 'play'
            ? checkPlay
            : checkGithub;
    if (!check) return;
    let active = true;
    (async () => {
      const found = await check();
      if (!found || !active) return;
      if (snoozed(await readLater(), found.key)) return;
      if (active) setUpdate(found);
    })().catch((e) => logWarn('update', `check failed: ${e.message || e}`));
    return () => {
      active = false;
    };
  }, []);

  const later = () => {
    saveLater(update.key);
    setUpdate(null);
  };

  const install = async () => {
    if (update.store !== 'github') {
      setError(null);
      if (await openStore(update.urls)) setUpdate(null);
      else setError(update.store === 'play' ? 'Could not open Google Play.' : 'Could not open the App Store.');
      return;
    }
    setError(null);
    setProgress(0);
    try {
      const target = `${FileSystem.cacheDirectory}XMartTrack-${update.versionCode}.apk`;
      await FileSystem.deleteAsync(target, { idempotent: true });
      const task = FileSystem.createDownloadResumable(`${RELEASE}/${brand.apkName}`, target, {}, (p) => {
        if (p.totalBytesExpectedToWrite > 0) setProgress(p.totalBytesWritten / p.totalBytesExpectedToWrite);
      });
      const result = await task.downloadAsync();
      if (!result || result.status !== 200) throw new Error(`download failed (${result?.status})`);
      const uri = await FileSystem.getContentUriAsync(result.uri);
      setProgress(null);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: uri,
        type: 'application/vnd.android.package-archive',
        flags: INSTALL_FLAGS,
      });
    } catch (e) {
      logWarn('update', `install failed: ${e.message || e}`);
      setProgress(null);
      setError('Download failed. Check the internet connection and try again.');
    }
  };

  if (!update) return null;
  const notes = cleanNotes(update.notes);
  const downloading = progress !== null;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => !downloading && later()}>
      <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 20, maxHeight: '80%' }}>
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: colors.teal,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialIcons name="system-update" size={30} color="#FFF" />
            </View>
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.text, marginTop: 10 }}>
              New version available
            </Text>
            <Text style={{ color: colors.muted, marginTop: 2, textAlign: 'center' }}>
              {update.store === 'play'
                ? 'A new version is ready on Google Play.'
                : update.store === 'appstore'
                  ? `Version ${update.versionName} is ready on the App Store.`
                  : update.versionName
                    ? `Version ${update.versionName} (build ${update.versionCode})`
                    : `Version ${update.versionCode}`}
            </Text>
          </View>
          {notes.length > 0 && (
            <>
              <Text style={{ fontWeight: '700', color: colors.text, marginBottom: 6 }}>What&apos;s new</Text>
              <ScrollView style={{ maxHeight: 220 }}>
                {notes.map((line, index) => (
                  <View key={index} style={{ flexDirection: 'row', marginBottom: 6 }}>
                    <Text style={{ color: colors.teal, marginRight: 8 }}>•</Text>
                    <Text style={{ flex: 1, color: colors.muted, lineHeight: 20 }}>{line}</Text>
                  </View>
                ))}
              </ScrollView>
            </>
          )}
          {downloading && (
            <View style={{ marginTop: 12 }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' }}>
                <View style={{ height: 8, width: `${Math.round(progress * 100)}%`, backgroundColor: colors.teal }} />
              </View>
              <Text style={{ color: colors.muted, marginTop: 6, textAlign: 'center' }}>
                Downloading {Math.round(progress * 100)}%
              </Text>
            </View>
          )}
          {error && <Text style={{ color: colors.offline, marginTop: 10, textAlign: 'center' }}>{error}</Text>}
          <Button
            title={downloading ? 'Downloading…' : update.store === 'play' ? 'Update on Google Play' : update.store === 'appstore' ? 'Update on App Store' : 'Update now'}
            icon={update.store === 'github' ? 'download' : 'system-update'}
            loading={downloading}
            style={{ marginTop: 16 }}
            onPress={install}
          />
          {!downloading && (
            <Button title="Later" outline style={{ marginTop: 10 }} onPress={later} />
          )}
        </View>
      </View>
    </Modal>
  );
}
