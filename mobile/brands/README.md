# Dealer apps (own name and logo, same server)

A dealer's own Android app is the XMart Track app with the dealer's name, logo, colours and package name.
It logs in to the **same server and database**: a customer added in the dealer's app, in the XMart Track
app or on the website is the same account everywhere (under that dealer). Nothing is copied or synced.
iPhone customers of the dealer use XMart Track from the App Store.

Nothing here is built until the owner asks for a dealer app.

## Adding a dealer (about 10 minutes)

1. Make a folder `brands/<id>` (lowercase, digits and `-`, e.g. `brands/pk-tracks`) with `brand.json`:

   | key | needed | what |
   |---|---|---|
   | `name` | yes | the app's name under its icon and on the login screen |
   | `androidPackage` | yes | its own package, never `site.xmarttrack.app` (e.g. `com.pktracks.app`); cannot change after release |
   | `server` | no | server address (default `https://xmarttrack.site`) |
   | `splashColor`, `notificationColor` | no | colours |
   | `apkName` | no | APK file name without `.apk` |
   | `updateRelease` | no | where the app looks for updates; default GitHub release `brand-<id>-latest`; `null` = none |

2. Pictures (PNG, same sizes as `mobile/assets`; any not given keep XMart Track's):
   `icon.png` (1024×1024), `adaptive-icon.png` (1024×1024, logo in the middle 66%), `splash-icon.png`,
   `logo-full.png` (welcome screen), `notification-icon.png` (white on transparent, 96×96).

3. Notifications: in Firebase (same project as XMart Track) add an Android app with the dealer's package, then
   download `google-services.json` and put it in `brands/<id>/` (it lists all the project's apps). The server
   sends to it with the same Firebase key; nothing changes on the server.

4. Build: GitHub → Actions → "Dealer Android APK" → Run workflow → brand `<id>`. The APK and its update file
   go to the release `brand-<id>-latest`; the app offers its own updates from there.

5. Accounts: make the dealer on the website or app (Add dealer: vehicle limit, sub-dealers). Their customers
   log in to the dealer's app with the same username and password as everywhere else.

`example-dealer` is a sample only (demo name and package); do not build it.

## Later

- Google Play: on the dealer's own Play account (`XMART_STORE=play` the same way as `android-play.yml`).
- WhatsApp: the dealer's own WhatsApp is set in Settings → WhatsApp accounts (website), not in the app.
