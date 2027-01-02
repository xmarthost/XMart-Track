# XMart Track – full project handbook

Start here. This page explains the whole project for a new person or a new Claude session: what it is, where
each part lives, how releases work, how to install / update / roll back the server, what is custom compared
with Traccar, which secrets exist (names only, never values) and what is still open.

Other documents:
- [`CLAUDE.md`](../CLAUDE.md): working rules (versions, commit titles, mobile safe area, checks).
- [`docs/VERSIONS.md`](VERSIONS.md): every version with its changes and the rollback command.
- [`docs/ROLLBACKS.md`](ROLLBACKS.md), [`docs/REMOVED-FEATURES.md`](REMOVED-FEATURES.md): what was undone and why.
- [`INSTALL.md`](../INSTALL.md): VPS installation.
- [`docs/PLAY-STORE.md`](PLAY-STORE.md) (English) and [`docs/PLAY-STORE-GUIDE-URDU.md`](PLAY-STORE-GUIDE-URDU.md):
  Google Play publishing; [`docs/play/`](play/): listing texts, icon, feature graphic, screenshots.
- [`docs/ANALYSIS-2026-11-22.md`](ANALYSIS-2026-11-22.md): the November 2026 tracking problem (it was the tracker).

## 1. What XMart Track is

A GPS vehicle tracking platform for Pakistan, run by XMart (dealer / reseller model):

| Part | Folder | What it is |
|---|---|---|
| Server | `src/` (Java 21, Traccar fork) | receives tracker data, stores it, sends alerts (push, SMS, WhatsApp) |
| Web panel | `traccar-web/` (React + Vite + MUI) | https://xmarttrack.site – admin, dealer portal, customers |
| Mobile app | `mobile/` (Expo SDK 58, React Native 0.88) | "XMart Track" for Android (APK + Google Play) and iOS (unsigned build) |
| XMart SMS | `sms-app/` (native Kotlin) | Android SMS gateway: an Android phone sends the alert SMS for the server |
| Installer | `install.sh` | one command installs or updates the whole server on a VPS |

- GitHub: https://github.com/xmarthost/XMart-Track
- **Working branch: `xmart-web-ui`.** `main` is the plain Traccar import (the repository's default branch on
  GitHub is still `main`; changing it to `xmart-web-ui` in Settings → General makes hand-started workflows such
  as "Google Play (AAB)" appear in the Actions list).
- Live server: https://xmarttrack.site (Ubuntu VPS). Android package / iOS bundle: `site.xmarttrack.app`.
- iPhone push (v2.46.0): Firebase iOS app with the APNs key (Development + Production) uploaded in Firebase;
  `mobile/GoogleService-Info.plist`; React Native Firebase messaging on iOS only (`mobile/react-native.config.js`,
  `mobile/plugins/withFirebaseIos.js`, `ios.useFrameworks: dynamic`). Voice alerts on iPhone: the extension
  `mobile/targets/voice-sound` (App Group `group.site.xmarttrack.app`) plays the server's WAV copy of the AI sound
  (`api/xmart/voice/audio/<hash>.wav`) as the notification sound; server side `XmartIosPush`.
- Users: admin → dealers (accounts with `userLimit` ≠ 0, can create customers) → customers. Accounts never
  expire; each vehicle has its own expiry.

## 2. Versions and releases

- One version number for everything, in the file `VERSION` (e.g. `2.17.3`). Features: 2.x.0, fixes: 2.x.y.
  Every version gets a row in `docs/VERSIONS.md`.
- Commit titles are user-facing (they appear in the app's "What's new" window and in release notes): plain words.
- GitHub Actions (`.github/workflows/`):

| Workflow | File | Runs when | Produces |
|---|---|---|---|
| Android APK | `android.yml` | push touching `mobile/**` or `VERSION` | release `vX.Y.Z` / `android-v<n>` / `android-latest` with `XMartTrack.apk` |
| iOS IPA (unsigned) | `ios.yml` | push touching `mobile/**` | `ios-v<n>` |
| iOS App Store / TestFlight upload | `ios-appstore.yml` | by hand only (secrets APPLE_TEAM_ID, ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8; see `docs/APP-STORE-GUIDE-URDU.md`, texts and pictures in `docs/appstore/`) | — |
| Server release | `server-release.yml` | push touching `src/**`, `traccar-web/**`, `install.sh` | `server-v<n>` |
| Web interface build | `web-build.yml` | push touching `traccar-web/**` | built web files (for small VPS) |
| XMart SMS APK | `sms-app.yml` | push touching `sms-app/**` | `sms-v<n>` and `sms-latest` (the SMS app updates from it) |
| Google Play (AAB) | `android-play.yml` | started by hand | `play-v<n>` AAB, optional upload to Play |

- The GitHub APK updates itself from GitHub (in-app "New version released" window). The Play build
  (`XMART_STORE=play`) has no GitHub updater; Play updates it. The two are signed with different keys, so a
  phone must uninstall one before installing the other.

## 3. Server: install, update, roll back

Install or update (same command; database, users and settings are kept):

```bash
curl -fsSL https://raw.githubusercontent.com/xmarthost/XMart-Track/xmart-web-ui/install.sh | sudo bash -s -- --branch xmart-web-ui --domain xmarttrack.site
```

Install an exact version (rollback), e.g. v2.17.0:

```bash
curl -fsSL https://raw.githubusercontent.com/xmarthost/XMart-Track/xmart-web-ui/install.sh | sudo bash -s -- --version v2.17.0 --domain xmarttrack.site
```

On the VPS:
- App: `/opt/xmart-track`, service `xmart-track` (`systemctl status|restart xmart-track`).
- Log: `tail -f /opt/xmart-track/logs/tracker-server.log`.
- Admin login and DB password: `/root/xmart-track-credentials.txt`.
- Firebase service account (push for the app and XMart SMS): `/root/firebase-service-account.json`.
- Database: MariaDB; web: nginx + Let's Encrypt; firewall opens 22, 80, 443 and tracker ports 5001–5300.
- Tracker ports used: GT06 / WanWay G19S 5023, H02 5013, JT808 5015, OsmAnd (phone apps) 5055.
- Installer settings: `web.persistSession=true`, `web.sessionTimeout=2592000` (30-day login),
  timezone Asia/Karachi, km/h, `status.ignoreOffline=gt06,jt808`, `copyAttributes` for battery/ignition/odometer.

GT06 logs for one tracker (example IMEI):

```bash
grep -a "353701092411038" /opt/xmart-track/logs/tracker-server.log | tail -50
```

## 4. What is custom (compared with Traccar)

### Server (`src/main/java/org/traccar/`)
- `handler/XmartStateHandler`: vehicle state (moving / idle / static / offline) with `xmState`, `xmSince`,
  `xmStopSince`, `xmTripStart` on each position. `DistanceHandler`: no distance from 0,0 fixes; new
  trackers start at 0 km.
- `api/resource/XmartDealerResource` (`/api/xmart/dealer`, `/fleet`, `/sms`): dealer portal, all customers'
  vehicles, dealer SMS on/off.
- `api/resource/XmartSmsGatewayResource` (`/api/xmart/sms-gateway/pending|status|register|messages|history`):
  the XMart SMS phone collects SMS to send. `sms/XmartSmsQueue` (ids start from the clock), `XmartSmsPush`
  (Firebase high-priority push wakes the phone), `XmartSmsManager`.
- `api/resource/XmartLinkResource` (`/api/xmart/link`): a customer adds a tracker to their own login with its
  IMEI and the 6-digit link code from the dealer (`xm.linkCode`); with `xm.selfLink` on, IMEI alone.
- `notificators/XmartAlertSms` (who gets the SMS, on/off rules, no duplicates), `XmartMessages` (default
  customer texts, editable by the admin as server attributes `xm.msg.sms.<type>` / `xm.msg.wa.<type>`),
  `NotificatorXmartWhatsapp`.
- `sms/XmartPhone`: phone number clean-up (+92 default, 03xx → +923xx; SMS only to Pakistani numbers).
- Command Logs: `model/XmartCommandLog` (table `tc_xm_commandlog`, `schema/changelog-xm-2.18.0.xml`), written by
  `CommandResource.send` (`?label=` gives the name) and filled with the reply by `CommandResultEventHandler`;
  read with `/api/xmart/commandlog?deviceId=&limit=` (`XmartCommandLogResource`).
- `handler/XmartGeofenceCut`: geofence attribute `xmCutOnExit` – after a geofence exit the engine is cut when
  the speed is 20 km/h or less (gives up after 2 h or when the vehicle is back inside); logged in Command Logs.
- `XmartStateHandler`: times before 2000 (1980-01-06 = tracker without a GPS fix) are not used.
- `helper/model/UserUtil.getTimezone`: Asia/Karachi unless the server or user sets `timezone`.
- `api/security/LoginService.findByPhone`: login with email, phone or username.
- `api/resource/ServerResource`: secret server attributes are hidden from non-admins.
- Main attributes: `xm.whatsappNumbers` (WhatsApp & SMS numbers), `xm.rights.noSms`, `xm.dealer.smsOff`,
  `xm.smsAlertsOff`, `xm.liveTrail`, `xm.liveTrailColor`, `xm.provider.*`, `xm.appUrl`, customer info
  `xm.contact` / `xm.email` / `xm.address` / `xm.remarks`, geofence `xmSchedule` / `xmPaused` / `xmDevices`.
- Tests: `src/test/java/...` (`XmartPhoneTest`, `XmartAlertSmsTest`, `XmartStateHandlerTest`,
  `DistanceHandlerTest`, `XmartSmsQueueTest`). Run `./gradlew test` and `./gradlew checkstyleMain`.

- Video cameras (v2.27.0, JT/T 808 + JT/T 1078, models H20P 4CH and H18P): `Jt808ProtocolEncoder` sends
  live video (0x9101, stream 0 HD / 1 smooth), recording playback (0x9201/0x9202), recording list (0x9205) and
  photo (0x8801) to the IP in `jt1078.host` (set to the server IP by install.sh) and port 5263 (`jt1078`).
  `Jt808ProtocolDecoder` joins multi-packet photos (0x0801) and recording lists (0x1205).
  `media/VideoStreamManager` makes HLS, records clips, keeps the recording list, and the JT1078 link is closed
  when nobody asked for the video for 60 s. API `api/stream/{deviceId}/...`: `{ch}/start`, `{ch}/stop`,
  `{ch}/photo`, `{ch}/record`, `recordings` (POST asks, GET reads), `files` (photos/clips in media.path),
  `{ch}/live.m3u8`. A vehicle has video when its model is a video model (trackerSetup.js `video`) or it has the
  attribute `videoChannels`. Camera setup is over the camera WiFi (docs/VIDEO-CAMERAS.md). Test without a
  camera: a simulator script that speaks JT808-2019 + JT1078 was used (H.264 test pictures per channel).

- Voice alerts (v2.30.0): `notificators/XmartVoice` makes the spoken lines (Urdu, Devanagari, English) and
  `NotificatorFirebase.sendVoice` sends them as a separate data-only message when the user attribute `xm.voice`
  (comma list: overspeed, geofenceEnter, geofenceExit, ignitionOn, ignitionOff, alarm) has that alert;
  `xm.voiceLanguage` = ur / en. App: `mobile/plugins/withVoiceAlerts.js` replaces Expo's Firebase messaging
  service with `XmVoiceMessagingService` (speaks with Android TextToSpeech: ur-PK, else hi-IN, else English;
  other messages go to Expo as before); screen Me -> Voice Alerts (`src/app/voice-alerts.jsx`, test lines with
  expo-speech). Plan for keeping camera recordings in external storage: `docs/plans/VIDEO-STORAGE-PLAN.md`.

### Web (`traccar-web/src/`)
- XMart shell: `common/components/xmart/` (AppHeader with customer selector, NavRail, CustomerDialog = one
  customer form for the whole site).
- Monitor list with status badges (`main/xmart/MonitorPanel`, `common/util/xmartStatus.js`), dealer dashboard
  `/dashboard` (`other/XmDashboardPage`), playback with parking markers (`other/XmPlaybackPage`), dealer
  portal (`other/DealerPage`), geofences like the app (`settings/XmGeofencePage`), SMS alerts and gateway
  (`settings/SmsAlertsPage`, `IntegrationsPage`), vehicle WhatsApp & SMS numbers in `settings/DevicePage`.
- `UpdateController` reloads after a new release; `index.jsx` reloads on a stale-chunk error.
- Check: `cd traccar-web && npm run lint && npm run build`.

### Mobile app (`mobile/`)
- Screens in `src/app/` (Expo Router): tabs (Monitor list/map, Alerts, Me), `device/[id]/playback`,
  customers, overview, geofences, reports, alert settings, appearance (layouts + themes + live line),
  SMS messages, notification setup, account (delete account).
- State: `src/state/` (`status.js` vehicle state, `vehicleLook.js` colours, `AppState`, `theme.js`).
- Map: MapLibre (`src/map/TrackMap`, `roadMatch`, `smoothMotion`).
- Opens on the List; Android back twice to exit.
- Account switching (`components/CustomerPicker`, `AppState.switchAccount`): a dealer / admin enters a
  customer's account with `POST /api/xmart/account/switch/{id}` (`XmartAccountResource`; the session keeps
  `xmHomeUserId`) and goes back the same way with their own id; `GET /api/xmart/account` gives the home
  account after the app reopens. Push is not registered while inside a customer's account. Command waiting / reply dialog and `device/[id]/command-logs`.
  Playback (`device/[id]/playback`, `components/PlaybackCalendar` using `/api/reports/summary?daily=true`;
  the route from `/api/xmart/track` = `XmartTrackResource`, compact gzip points).
  Geofence map place search: `components/PlaceSearch` (built-in Pakistani cities + OpenStreetMap search).
- Rules: keep buttons above the navigation bar (`useContentStyle()` / `useSafeAreaInsets()`), and run
  `mobile/scripts/check.sh` before every app release.
- Icon / splash: `mobile/assets/icon.png`, `adaptive-icon.png` (white background), `splash-icon.png`
  (white splash), `notification-icon.png`.

### XMart SMS (`sms-app/`, version in `sms-app/VERSION`)
- Kotlin, `site.xmarttrack.sms`. `GatewayService` (foreground service, wake/wifi lock, long poll, watchdog),
  `PushService` (Firebase wake-up), `KeepAliveReceiver` / `KeepAliveJob`, `Checks` (battery / auto-start
  checklist incl. Tecno / Infinix / itel), `History` (sent SMS, no duplicates), `Updater` (installs
  `sms-v<code>` after checking the version code).
- Connects with the server address and the gateway token from the web panel (Integrations).

## 5. Secrets (names only – values are never written in the repository or in chat)

| Where | Name | Used for |
|---|---|---|
| GitHub → Settings → Secrets → Actions | `PLAY_UPLOAD_KEYSTORE_BASE64`, `PLAY_UPLOAD_STORE_PASSWORD`, `PLAY_UPLOAD_KEY_ALIAS` (`upload`), `PLAY_UPLOAD_KEY_PASSWORD` | signing the Play AAB |
| GitHub secret | `PLAY_SERVICE_ACCOUNT_JSON` | optional: automatic upload to Play |
| GitHub secret | `GOOGLE_MAPS_API_KEY` | optional: street addresses in the app |
| VPS | `/root/firebase-service-account.json` | push notifications |
| VPS | `/root/xmart-track-credentials.txt` | admin login, database password |
| Web panel | SMS gateway token | XMart SMS phone login (regenerate if it was ever shared) |
| Owner's computer | `upload-keystore.jks` + passwords | Play upload key (keep a backup) |

## 5a. Voice alerts per phone (v2.40.0)
- Each phone keeps its own vehicle choice in `files/voice-cars.json` (`{ "<userId>": [deviceIds] }`, no entry =
  all cars), written by `src/components/VoiceCars.jsx` (`saveVoiceCars` in `state/snapshot.js`). Never deleted
  on log-out; app updates keep it (only uninstall / clear data removes it). Do not rename the file or its format:
  the Kotlin `XmVoice.chosen()` reads it when the app is closed.
- The server adds `xmDeviceId` and `xmUserId` to every voice message (NotificatorFirebase.sendVoice).
- `components/VoiceIntro.jsx`: one-time card (prefs `voiceIntroSeen`) that opens Voice Alerts.

## 5c. Smart voice road alerts (v2.41.0)
- Plan: `docs/PLAN-AI-VOICE-ROAD-ALERTS.md`; names and formats shared by server / app / web: `docs/ROAD-ALERTS-CONTRACT.md`.
- Server package `org.traccar.road`: `RoadAlertEngine` (rules, run by `handler/XmartRoadHandler` on a background
  thread), `RoadVoice` (who hears it; `NotificatorFirebase.speakRoad`), `RoadGraph` / `RoadAhead` / `RoadIndex`
  (road map, road ahead, points grid), `RoadLimits` (speed table first, then OSM, then defaults), `RoadTexts`
  (all sentences), `RoadStore` (media/road/*: admin points, reports, broadcasts, data versions, speed table,
  settings with the traffic key, chmod 600), `RoadTraffic` (fleet speeds, TomTom optional, monthly cap 0 = no paid
  calls), `RoadTrips` (usual destinations), `RoadOwnerAlerts` (scheduler: night, maintenance, documents, daily
  summary), `RoadWeather` (fog on M-2 via Open-Meteo). API `api/resource/XmartRoadResource` at `/api/xmart/road`.
- Bundled data `src/main/resources/road/` (cameras CSV per city: Lahore 183, Islamabad 148, Rawalpindi 176 (v2.42.0,
  from `docs/research/islamabad-safe-city-cameras.csv`; 90 unsure in `islamabad-unsure-cameras.csv`, not loaded), OSM roads / points / city areas, speed table);
  regenerate with `docs/research/road-data/build_road_data.py`. New city cameras: add `road/cameras-<city>.csv`
  or import the CSV on the web page (new data version, one click back).
- App (v2.42.0): Voice Alerts = one list of switches, vehicle alerts + road alerts (customer: user attributes `xm.voice`,
  `xm.road.off`; admin: server `xm.voice.default` + road settings `serverOff`, customers do not see those, GET
  `/api/xmart/road/features`). Road alerts follow My vehicles (voice-cars.json) like every voice alert ("I drive this
  car" removed). Camera mode / first / lead: server attributes `xm.road.camera|first|lead` (a user attribute still wins).
  Admin speaker per row = `/api/xmart/voice/cloud/preview` (road keys too; returns the text and the AI error). Admin screen `app/road-admin.jsx`.
  v2.42.2: the app never uses the phone's GPS (owner's choice): driver mode, the map "Camera here" / report buttons
  and "My GPS" were removed with expo-location. New camera places come from the owner (third-party app) and go into
  `road/cameras-<city>.csv` in an update, or the web page import. Web: Settings -> Road alerts (`settings/RoadAlertsPage.jsx`).
- v2.43.0: road pushes go only to tokens in user attribute `xm.road.tokens` (the app registers with
  `POST /api/xmart/account/push {token, road: true}`; older / Play Store apps without it get no road alerts).
  AI voice keys: `media/voice-cloud.json` holds `key` + `moreKeys` (+ `voiceSource`); `XmartCloudVoice.synthesize`
  tries them in turn and pauses a key without credit for 6 h; GET /api/xmart/voice/cloud returns `keys` (id, last 4).
- Mobile checks: `scripts/check.sh` also runs `scripts/check-imports.py` and `scripts/screen-test` (renders Voice Alerts) (every imported name must be exported;
  v2.42.0 crashed the Voice Alerts screen because ROAD_GROUPS had been deleted).
- Tests: `src/test/java/org/traccar/road/` incl. `RoadRealTripTest` (15 km Lahore drive on the real data, 22 cameras ->
  5 messages).

## 5b. Store releases (2026-12-26)
- v2.39.2: Play build 1007 (`play-v1007`) uploaded to **production** (status completed) → Google review.
- v2.39.2: iOS build 7 uploaded (`ios-appstore.yml`, runner `macos-latest`), version 2.39.2 made and
  **submitted for App Review** by `ios-appstore-listing.yml` with `submit = true` (released after approval).
  Live before that: 2.27.3.
- If GitHub has no Apple-chip Mac ("not acquired by Runner"), run the upload again or pick another label
  (`macos-15`, `macos-26`); Intel (`macos-15-intel`) cannot build Expo 58.
- v2.40.0: Play build 1008 (`play-v1008`) to production; iOS build 8 submitted for App Review (the waiting
  2.39.2 submission was taken back and the version renamed to 2.40.0 by `asc_status.rb`).
- Update popup (v2.51.0): Play app -> `mobile/modules/xm-store-update` (Play In-App Updates API, autolinked local Expo
  module); iPhone -> `itunes.apple.com/lookup?bundleId=...&country=pk`; GitHub APK -> update.json. Logic in
  `mobile/src/components/UpdatePrompt.jsx`; "Later" is kept in `update-later.json` for 2 days per version.
- v2.51.0 (2026-12-31): Play AAB to **production** (completed) -> Google review; iOS build 11 uploaded and 2.51.0
  **submitted for App Review** (live before: 2.40.0).
- v2.52.2 (2027-01-02): Play AAB to production (completed) -> Google review. iOS 2.52.3 build 14 submitted for App
  Review (2.51.0 with the store update popup is live). `ios-appstore.yml` now removes old "Created via API"
  development certificates first (`.github/scripts/asc_dev_certs.rb`): Apple's limit had stopped the archive.
- Apple warning ITMS-90725: from April 2027 builds need Xcode 27 / iOS 27 SDK.

## 6. Google Play status and next steps (December 2026)

Done:
- Organization developer account verified (no 12 testers / 14 days rule).
- GitHub default branch is `xmart-web-ui`; the "Google Play (AAB)" workflow runs from the Actions tab.
- Internal testing works: build **1001** (`play-v1001`, commit `d379490`) is installed from Play on the
  owner's phone. That build still has the teal icon (made before the final logo).
- Build **1002** (`play-v1002`, commit `7455e22`) has the **final logo on white**: upload `XMartTrack.aab`
  from https://github.com/xmarthost/XMart-Track/releases/tag/play-v1002 to Internal testing → Create new
  release → Save → Review → Start rollout. The phone then gets it as a Play update.
- Listing graphics ready in `docs/play/` (final logo on white).

Why the Play page shows a grey Android icon and "site.xmarttrack.app (unreviewed)": the store listing
(name, icon, texts) is not filled in / not reviewed yet. Internal tests show that placeholder until the
Main store listing is saved and the app has been reviewed once. The icon on the phone's home screen comes
from the AAB itself (build 1002 fixes it).

If the internal testing link ever shows "not found" again, check in this order:
1. Play Console → Testing → Internal testing → **Releases**: the release must be **rolled out**
   ("Start rollout to Internal testing"), not saved as a draft. For a new app the first release can take a
   few hours (sometimes longer) to become available after rollout.
2. Internal testing → **Testers** tab: the email list that contains the owner's email must be **ticked** for
   this track, then **Save changes**.
3. Open the **"Join on the web" / opt-in link** from the Testers tab (not a Play Store search) while signed
   in to Chrome with **the same Google account** that is on the list, and press **"Become a tester" /
   "Accept invite"**. Only after that does the Play Store link open.
4. On the phone the Play Store must use **that same Google account** (Play Store → profile picture →
   switch account). Many "not found" cases are a different account on the phone.
5. Dashboard → **Publishing overview**: if changes are waiting ("Send changes for review"), send them;
   with managed publishing on, press "Publish changes".
6. If the GitHub APK is installed on the phone, uninstall it first (different signing key).

Then, to publish:
1. App content: privacy policy `https://xmarttrack.site/privacy.html`, account deletion
   `https://xmarttrack.site/delete-account.html`, app access (reviewer login, see `docs/play/LISTING.md`),
   ads (none), content rating, target audience (18+), data safety, news app (no), government app (no).
2. Main store listing: texts from `docs/play/LISTING.md`, icon `docs/play/icon-512.png`, feature graphic
   `docs/play/feature-graphic-1024x500.png`, screenshots `docs/play/screenshots/phone-01..05.png`.
3. Android developer verification: register the package name `site.xmarttrack.app`.
4. Production → Create release → choose the tested build (or upload a new AAB) → Send for review.
5. Later releases: GitHub Actions → **Google Play (AAB)** → Run workflow (branch `xmart-web-ui`; track and
   status). With `PLAY_SERVICE_ACCOUNT_JSON` the workflow uploads to Play itself.

Update 2026-12-07: automatic upload works. Build **1004** (`play-v1004`, version 2.19.1, commit `e438917`)
was uploaded by the workflow to the **production** track with status completed (Play edit committed);
Google reviews it, then it rolls out to users.

### Automatic upload: `PLAY_SERVICE_ACCOUNT_JSON` (set and working since build 1004)
Build 1001's log says "No PLAY_SERVICE_ACCOUNT_JSON secret", so uploads are still by hand. To set it up
(the very first release must be uploaded by hand anyway, which is done):
1. https://console.cloud.google.com → create or choose a project (e.g. "xmart-track-play").
2. APIs & Services → Library → enable **Google Play Android Developer API**.
3. IAM & Admin → Service accounts → Create service account (e.g. `play-upload`); no Google Cloud role needed.
4. Open it → Keys → Add key → Create new key → **JSON**: a `.json` file downloads. Keep it private.
5. Play Console → **Users and permissions** → Invite new users → paste the service account email
   (`...@...iam.gserviceaccount.com`) → App permissions: add XMart Track with **Release apps to testing
   tracks**, **Manage testing tracks and edit tester lists** (and **Release to production** if wanted) →
   Invite user. It can take up to a day before Google accepts the new account.
6. GitHub → Settings → Secrets and variables → Actions → New repository secret → Name
   `PLAY_SERVICE_ACCOUNT_JSON`, Secret = the whole text of the JSON file → Add secret. Then delete the
   downloaded file from the computer (or keep it in a password manager).
7. Test: Actions → Google Play (AAB) → Run workflow → track `internal`, status `draft`; the step
   "Upload to Google Play" must be green and the draft appears in Play Console.

Points to settle before a big public launch (see `docs/PLAY-STORE.md` section 6): official map tile source,
own OSRM server for road matching, restrict the Google key to the package name and the Play signing SHA-1.

## 7. Open items and offers not done yet

- `server.timeout` in the installer (drop half-open tracker connections sooner).
- H02 model-specific command set (S20 parameters differ from the protocol PDF).
- Forwarding positions to WanWay; ignore 0,0 positions everywhere; Ruhavik-style vehicle models.
- The Play listing screenshots use demo data; replace them with real screens later if wanted.

## 8. How to work on this project (for a new Claude session)

1. Clone and use the working branch:

```bash
git clone https://github.com/xmarthost/XMart-Track.git && cd XMart-Track && git checkout xmart-web-ui
```

2. Read `CLAUDE.md` and this file. Answer the owner in Roman Urdu, in plain words.
3. Before a release: server `./gradlew test checkstyleMain`, web `npm run lint && npm run build`
   (in `traccar-web/`), app `bash mobile/scripts/check.sh`.
4. Bump `VERSION`, add a row to `docs/VERSIONS.md`, commit with a plain-words title, push to
   `xmart-web-ui`, and give the owner the server update command from section 3.
5. Never paste or commit keys, passwords, tokens or customer data.

### Dealer chain and vehicle package (v2.31.0)
- `XmartHierarchy` (server): every account above an account manages it and has its vehicles (ManagedUser / Device
  permissions are copied up the chain; older accounts are filled in when a dealer opens the portal, at most every 10 min).
- Dealer rights (user attributes): `xm.rights.subDealers` (may create dealers), `xm.rights.subCustomers`
  (false = customers may not get sub-customers). Nobody can give a right they do not have.
- Vehicle limit of a dealer (`deviceLimit` > 0) counts the vehicles of the dealer and everyone under them;
  adding a tracker anywhere in the chain is refused when any dealer above is full.
- `GET api/xmart/dealer` gives each account `parentId` (tree) and `quota` {limit, used} for the signed-in dealer.

### Voice alerts for all accounts (v2.33.0)
- Server attributes: `xm.voice.off` (true = off for everyone), `xm.voice.default` (alerts for accounts without
  their own `xm.voice`). A user's `xm.voice` = `none` means the customer switched them off.
- `POST api/xmart/dealer/voice-reset` (administrator) removes every account's own choice ("Push to everyone").
- Vehicle names are spoken by `XmartVoice.spoken` / `voiceText.spoken` (same rules on server and app).


## Online Urdu voices (v2.35.0)

- Me → Voice Alerts (administrator) → "Online Urdu voices": Google Cloud Text-to-Speech or Microsoft Azure Speech.
  The API key is typed there; it is kept only on the server in `media/voice-cloud.json` (chmod 600) and never sent back.
- The server lists the service's Urdu voices (Google `ur-IN-…`, Microsoft `ur-PK-UzmaNeural` female, `ur-PK-AsadNeural`
  male, plus India voices), makes each alert sentence as an MP3 once (`media/voice-cache/`) and sends its link
  (`xmSpeakUrl`, `api/xmart/voice/audio/<sha256>`) with the voice message; the phone plays it, otherwise it uses its own voice.
- v2.36.0 adds AI voices: ElevenLabs (`api.elevenlabs.io`, model `eleven_v3`, library voices filtered `language=ur`, added to
  the account when chosen) and Uplift AI (`api.upliftai.org/v1/synthesis/text-to-speech`, voices v_30s70t3a, v_meklc281, v_8eelc901).
- Vehicle numbers: letters one by one, digits one by one, pause only at a dash/space (XmartVoice.spoken, voiceText.js).

- v2.37.0: voice is sent by NotificationManager.speak() for every voice event to the vehicle's accounts (no push alert
  needed); no server default = all types (XmartVoice.ALL, incl. offline). Speed limit = device / server attribute
  `speedLimit` (knots), set in the app (vehicle settings; Me → Voice Alerts for all). Register on/off = server `registration`.

## WhatsApp accounts and dealer apps (v2.47.0)

- Settings → WhatsApp accounts (`traccar-web/src/settings/WhatsappAccountsPage.jsx`, API `api/xmart/whatsapp`,
  `XmartWhatsappResource`). Code in `src/main/java/org/traccar/whatsapp/`: `WaStore` (setups in
  `media/whatsapp/account-<owner>.json`, owner 0 = main; secrets AES-GCM with `media/whatsapp/secret.key`, files 600;
  send log `log-<owner>.json`; Chatwoot contact/conversation ids `contacts-<owner>.json`), `WaTemplates` (11 templates
  `xt_*`, ur + en), `WaOfficial` (Meta Graph templates create/sync, Chatwoot send, webhook, recheck every 5 min),
  `WaRouter` (who sends: nearest own setup in the chain, `off` = none; our own customers = main setup; dealers'
  customers without a setup = main XMart Sender only while `dealersUseSender` is not false; never main official).
- `NotificatorXmartWhatsapp` asks `WaRouter`; XMart Sender unchanged for the main account (server `xm.wa.*`), a dealer
  may have own sender account/secret. `xm.rights.noWhatsapp` still switches WhatsApp off first.
- Chatwoot webhook: `https://<server>/api/xmart/whatsapp/webhook/<owner>` (HMAC `X-Chatwoot-Signature`, 5 min), only
  that setup's inbox is used. Owner steps and rules: `docs/WORKPLAN-WHATSAPP-DEALER-APPS.md`.
- Dealer apps: `mobile/brands/README.md` (`XMART_BRAND`, `scripts/apply-brand.sh`, workflow `android-brand.yml`, manual
  only). No dealer app has been built; `example-dealer` is a sample.

## Fewer alerts (v2.48.0)

- `RoadFeature.Use`: REMOVED features never speak (server checks in `RoadVoice.prefs/userOff/send`, so old apps too):
  usualTrip, school, breaker, toll, railway, danger, fog, longDrive, harsh, maintenance, documents, dailySummary.
  OPT_IN: night (on only when the user attribute `xm.road.on` lists it). App list `mobile/src/api/road.js`, web
  `traccar-web/src/settings/road/roadApi.js`.
- `org.traccar.notification.SpeedAlertLimit`: per vehicle, two speed alerts within 10 min, then 15 min quiet
  (overspeed events in `NotificationManager.updateEvent`, road ROAD_LIMIT / MOTORWAY / CAMERA_SPEED in `RoadVoice.send`).

## Vehicles on this phone (v2.49.0)

- App Notification Settings (`mobile/src/app/notification-setup.jsx`, shown on Android and iPhone) has the picker
  `VoiceCars kind="alerts"`; the choice is saved in `alert-cars.json` and sent as `alertCars` with the push token
  (`POST api/xmart/account/push`). The server stores it per token as user attribute `xm.push.cars.<hash>`
  (`XmartIosPush.alertCarsKey/getsAlerts`) and `NotificatorFirebase.sendAsync` leaves out phones that did not
  choose the event's vehicle. Empty / missing = all vehicles (older apps).
- Voice alerts keep their own "My vehicles (this phone)" choice. Menu title now "AI Voice Alerts".
