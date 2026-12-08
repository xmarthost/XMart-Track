# Versions

From 2.0.0 on, every update has ONE version number for server, web and apps, kept in the file `VERSION`.
When `VERSION` changes, GitHub Actions publishes the release **vX.Y.Z** with:
- the Android APK of that version,
- the web interface build (for VPS that cannot build it),
- the list of changes since the previous version,
- the command to install exactly that server version.

Roll back the server to a version (database, users and settings are kept):

```bash
curl -fsSL https://raw.githubusercontent.com/xmarthost/XMart-Track/xmart-web-ui/install.sh | bash -s -- --version v2.0.0 --domain xmarttrack.site
```

Roll back the app: download `XMartTrack.apk` from the release vX.Y.Z and install it over the current app.

All releases: https://github.com/xmarthost/XMart-Track/releases

| Version | Date | What it is |
|---|---|---|
| v2.3.0 | 2026-11-29 | MiCODUS MV710G support: model in the vehicle settings (JT808, port 5015), its own command list (relay fuel cut, timer, overspeed, centre/SOS numbers, status), text commands and replies over JT808; unsupported commands are greyed out per tracker; armed / door / battery shown when a tracker reports them. |
| v2.4.0 | 2026-11-29 | MiCODUS MV710G full command list from its printed manual: arm / disarm, auto arm, sensor level, vibration / movement / engine / power cut / low voltage / door alarms with alert way, heartbeat, turn points, mileage, SOS by position and delete, centre number with password, status / location / address / version enquiries, restart. Tracker type switch on the Commands page. |
| v2.5.0 | 2026-11-29 | Tracker detected from its protocol (no model chips on Commands); More page lists every tracker function with icons (MV710G full list; G19S adds vibration and overspeed alarms, arm delay, turn points, maps link, address, version, restart, delete centre number); More button on the vehicle card; smoother car: even speed between fixes, follows the road through bends, U-turns and roundabouts and points the way it drives; playback uses only GPS fixes in time order; server keeps JT808 trackers online over short disconnects and reads MiCODUS replies in other message types. |
| v2.5.1 | 2026-11-29 | MiCODUS replies shown without the "SMS," prefix (e.g. "SET TIMER OK"). |
| v2.6.0 | 2026-11-29 | Green ring round a vehicle with the engine ON; car popup updates live, shows the vehicle name and driving / parked time; address refreshes while driving; More button last on the vehicle card; new More page (engine first, then reports, then tracker functions) with glossy 3D round icons; layouts renamed (Navigator, Explorer, Command Center, Fleet Desk, Easy Drive) and redesigned; themes renamed (Arctic, Ocean, Midnight) plus new Graphite. |
| v2.7.0 | 2026-11-29 | Customer accounts and dealer portal: admin creates dealers, dealers create customers (validity, rights, vehicles), customers can sign up in the app (when allowed) and link a tracker with its IMEI and a 6-digit link code; a linked tracker is shared with the customer's dealer; customers can remove a vehicle from their own account; wrong codes are limited to 10 an hour. |
| v2.8.0 | 2026-11-29 | Dealer portal on the web (new Dealer page: customers, vehicles, online, expiring in 30 days, expired, not given; set expiry with quick buttons or a custom date; give vehicles to customers; add vehicles straight to a customer; open any vehicle on the map) and a matching mobile dealer dashboard. Expiry moved from accounts to vehicles: accounts never expire, an expired vehicle turns red, shows Expired with a message and stops updating while the other vehicles keep working; only dealers / admin can change a vehicle's expiry. Link codes removed (dealers add trackers and give them to customers). Tracker setup commands use the server IP (SERVER,0,IP,PORT#). |
| v2.9.0 | 2026-11-29 | Every tracker model Traccar supports (2,189 models, 268 protocols, from traccar.org/devices) in a searchable model list on the app and the web; the chosen model gives its server port and setup SMS commands with the server IP (GT06, MiCODUS, Sinotrack, Coban, Teltonika, Meitrack, Queclink, watches, phone apps, clones…); other trackers get a general command list; installer opens all tracker ports 5001-5300 (TCP and UDP); Me → SMS alerts shows only SMS (WhatsApp is set per vehicle, push test removed). |
| v2.10.0 | 2026-11-29 | Administrator sees every vehicle (dealers' and customers'): on the map, live, in playback and reports, so "Show on map" from the portal works on the app and the web. Playback loads the route on its own (a failed trips/stops report no longer hides it) and says why it is empty. No "Add your first tracker" flash while vehicles load. Login by username too. Dealer rights per customer: add trackers, change vehicle settings, send commands, fuel cut (enforced on the server), command groups, playback/reports, geofences, share, alert settings, navigate; a customer cannot change his own rights; trackers a customer adds are linked to his dealer. |
| v2.10.1 | 2026-11-30 | Admin Monitor shows only the admin's own vehicles again; a dealer's or customer's vehicle opened from the portal shows on its own screen (app) or alone on the map as "Portal: name" (web) with its live position, playback and commands. Green journey line follows the road the car really drives under a flyover (direction of travel and time sent to road matching). |
| v2.11.0 | 2026-11-30 | Customer rights on the web too (Dealer page → Customers → Rights: add trackers, vehicle settings, commands, fuel cut, command groups, playback/reports, geofences, share, SMS alerts, navigate); dealers open the website on their dashboard; the green line is cut where the car passes under a flyover (bridges from OpenStreetMap), so it no longer runs across the ring road. |
| v2.11.1 | 2026-11-30 | SMS gateway: the on/off control is now a clear "SMS sending ON / OFF" switch; when sending is off the test says so instead of "sent"; every SMS (sent, failed, switched off) is written to the server log. |
| v2.2.1 | 2026-11-29 | Pro layout: full-screen map while a vehicle is open (no header or tab bar), one small top card, a small details popup on the car (tap the car to show / hide), slimmer button bar. |
| v2.2.0 | 2026-11-29 | New Pro layout (address and details cards, five big buttons, More page with all functions); up to 3 SOS numbers; new animated start screen; Classic stays the default layout. |
| v2.1.0 | 2026-11-28 | Layouts change the whole map screen (new Full Map layout, compact and big vehicle cards, button styles); fast share-location page; fix for the error on shared links. |
| v2.0.1 | 2026-11-28 | Fix: app stayed on the green start screen after updating to 2.0.0. |
| v2.0.0 | 2026-11-28 | Phase 1: 5 layouts, Light / XMart Teal / Dark themes, vehicle icons and colours, trips report, live share link, moved-while-parked alarm, automatic history cleanup, version releases. |
| v2.12.0 | 2026-11-29 | New XMart SMS Android app (separate APK, release sms-latest): sends the server's alert SMS from the phone's own SIM (SIM 1 / SIM 2 choice), keeps a history of every SMS with sent / delivered / failed, runs in the background and starts after a reboot, and offers its own updates inside the app. Server: SMS provider "XMart SMS app" with a gateway token and a list of sent SMS in Settings → Integrations. |
| v2.13.0 | 2026-11-30 | XMart SMS app connects (the server no longer refuses its token); alert SMS go to the vehicle's "WhatsApp & SMS numbers" (one list, +92 added automatically, SMS to Pakistani mobile numbers only); SMS on/off for everyone (admin), per dealer and per customer, in the app and on the website; the admin can change every SMS / WhatsApp text customers get; sign in with email, mobile number or username on the website and in the app. |
| v2.13.1 | 2026-11-30 | The installer installs XMart Track by default (it installed the plain Traccar server when no branch was given, so the dealer portal and the SMS app got "404"); gateway token, WhatsApp secret and SMS login are no longer shown to visitors of the server address (only to the admin). |
| v2.14.0 | 2026-11-30 | Alert SMS reach the XMart SMS app instantly by push (Firebase, the method of the Traccar SMS gateway), also when the phone sleeps or the app is in the background; the app's own connection stays as the backup. XMart SMS 1.3.0: shows "Instant push: ON", sends each SMS once even when it arrives both ways. |
| v2.15.0 | 2026-12-01 | Vehicle lists show since when a vehicle is static / idle / moving, its speed and the km of the current drive; the same state colours for everyone (green moving, orange idle, blue static, red offline); a tracker that stopped reporting shows red Offline (Inactive only for one that never connected); live route line on/off (off by default) with its own colour; P marks where the vehicle parked in playback; new Add Customer form with copy / WhatsApp of the login; Tracksolid-style dealer dashboard after sign-in; dealers see all customers' vehicles and search customers by name, username, email or phone with online/total counts; a new tracker's mileage starts at 0; a vehicle without a location shows at 0,0 instead of another vehicle's place. Screenshots: docs/screenshots/v2.15.0. |
| v2.15.1 | 2026-12-01 | Settings → Customers (/settings/users) uses the same new customer form as the dealer portal, for new customers and for editing (contact, phone, email, address, remarks, status); its list shows login, phone, type and status; the old Traccar user form stays for the administrator under "Advanced settings". |
| v2.16.0 | 2026-12-01 | The app opens on the vehicle list (not the map); Android back on Monitor closes the open vehicle, then goes from the map to the list, and on the list shows "Press again to exit" (a second press within 2 seconds closes the app). |
| v2.17.0 | 2026-12-01 | XMart SMS sends again after a server update (SMS numbers no longer restart at 1, which made the phone skip new SMS; XMart SMS 1.3.1); website stays signed in for 30 days and over server updates, and no longer keeps loading after a new version; geofences on the website like the app (circle around a vehicle, vehicles, schedule always / one time / daily / chosen days, pause, enter / exit alerts); vehicle settings on the website have WhatsApp & SMS numbers and theft protection; in the app the car no longer crosses houses or turns the wrong way when a drive starts. |
| v2.17.1 | 2026-12-02 | New XMart Track app icon (the new X logo with the orange pin), on a dark blue background on the phone and on the start screen; new Google Play pictures (icon, feature graphic and 5 phone screenshots in `docs/play/`). |
| v2.17.2 | 2026-12-02 | App icon in the app colours: the X logo with the orange pin is now on teal instead of dark blue; the start screen is teal again like before; Google Play pictures updated to match. |
| v2.17.3 | 2026-12-02 | Final XMart Track logo (white and green X with the orange pin and ring) on a white background: app icon, start screen (now white), login and header logo; Google Play pictures updated. |
| v2.18.0 | 2026-12-07 | Pakistan time (Asia/Karachi) everywhere by default: SMS, WhatsApp, push, app and website show the same time. Commands: the app waits on screen until the tracker replies and shows the reply with Copy / Share; new Command Logs page (button at the top right) with name, IMEI, content, send time, account, status, reply and reply time; the replies list under the commands is removed. Geofence option "Cut engine when the vehicle leaves" (cut only at 20 km/h or slower, nothing is cut if the vehicle comes back first) and a city / place search on the geofence map. Dealers switch into a customer's account like WanWay: tap the name at the top, search customers (name, username, phone or car number) with online / total vehicles, and go back the same way. |
| v2.18.1 | 2026-12-07 | Fixes: going back from a customer's account always works and is done from the name list at the top (the "Back to mine" bar is removed; the server remembers who signed in); the command reply now always shows on screen (matched by log, not by the phone's clock; waits up to 90 s); new trackers without a GPS fix no longer show 1980-01-06 and "17137d" parked ("No GPS fix yet", times count from the server time). |
| v2.18.2 | 2026-12-07 | Fixes: when the screen is switched back on (or after a long gap or another account), the car and the map go straight to the latest position instead of driving across houses; the map no longer stays empty while it glided a long way; latest positions are loaded at once when the app comes back. |
| v2.19.0 | 2026-12-07 | Playback like WanWay: the calendar opens first (days without a track in grey), the chosen day loads with a loading sign; every drive and parking card can be tapped: a drive plays only that drive, a parking shows its place (tap again or "Show whole day" for the full day); header shows time, km driven and speed; day summary with driving time, km, average speed and parking time. Live map: a position older than the one shown is never applied and a moving car never steps backwards, so it no longer runs back and races forward when a fix comes late. |
| v2.19.1 | 2026-12-07 | Playback loads in a second or two: new small track for the app (`/api/xmart/track`, about 70 times smaller than the route report, gzip); drives and parkings show while the route loads; tapping a drive or parking moves the map there at once and the map follows the car while it plays. Needs the server update. |
| v2.20.0 | 2026-12-08 | New XMart Track logo: full logo on the start screen (full HD) and on the splash; new app icon (the logo without the words, so it stays big). Playback like WanWay: the car drives by the clock of the drive (Slow 10x, Medium 30x, Fast 90x) and glides smoothly along the road between GPS points instead of jumping from point to point; when play starts the map zooms close to the car and moves with it; tapping a drive zooms to its start and plays it from there; parkings are small numbered pins (number also on the parking card) instead of big P signs with times. APK on GitHub only, not on Google Play yet. |
| v2.21.0 | 2026-12-08 | New app icon (full teal icon, no white edges) and logo on the start screen; the app opens at once with the vehicles saved last time and checks the login meanwhile; today's playback loads in the background when a vehicle is opened. Alerts go only to the numbers saved on each vehicle (account-wide "master" numbers removed); the WhatsApp & SMS Alerts page, Diagnostics and the alert-numbers fields are for the administrator only, and the administrator's alert choices apply to every vehicle whose accounts have none of their own. New switch: WhatsApp alerts on/off per customer or per dealer (a dealer's switch covers all their customers), app and website. Settings tidied with professional titles (My Dealer Portal, Add a Tracker, Notification Settings, Auto-start…), duplicate "Devices (add by IMEI)" and Geofences removed from Settings, notification test removed. A driving vehicle that stops for up to 3 minutes (traffic, signal) stays Moving instead of turning Idle. Classic map shows a little more around the car. Action labels (Commands) always stay on one line. Needs the server update. |
| v2.21.1 | 2026-12-08 | Phone icon is the new X logo with the orange pin (no black corners: round on round-icon phones, white corners where icons are square); the first screen when the app opens shows the whole logo with the words, matched to the welcome screen, which now stays 2.5 seconds before the app opens. Classic map zoom-out halved (5% instead of 10%). App only, no server update needed. |

## Earlier versions (before 2.0.0, by commit)


Each server version below is a commit. To install an older (or newer) version on the VPS, run the installer
with `--version <full commit hash>`; the database, admin account and settings are kept. To go back to the
newest code, run it with `--branch xmart-web-ui`.

```bash
curl -fsSL https://raw.githubusercontent.com/xmarthost/XMart-Track/xmart-web-ui/install.sh | bash -s -- --version da36571cb53319206e729e1fd36880a7f74d87b1 --domain xmarttrack.site
```

| Version | Commit (use with --version) | Date (PKT) | What it is |
|---|---|---|---|
| v1.0.0 | `738c9cfc985f545d2e95ec310dea0ea305cc262b` | 20 Nov | Original Traccar code the project started from. |
| v1.1.0 | `290ad42ed051232c7ddaaa4a3e84ac3d07edb3d8` | 21 Nov 13:08 | Version that was live when tracking was confirmed working (21 Nov 13:56, moving 49 km/h). |
| v1.2.0 | `f5f7ff4f44ce7c3033994f8083b0b6635957e389` | 21 Nov 13:30 | v1.1.0 + tracker time read as UTC (5-hour shift fix). |
| v1.3.0 | `da36571cb53319206e729e1fd36880a7f74d87b1` | 22 Nov 12:12 | Original GT06 replies restored, Firebase off, queue protection, G19S voltage. |
| v1.4.0 | `16822ba465d359ab8fceb9ac5b40d531f738c695` | 23 Nov | Green line only from real GPS fixes while driving (web + app); versioned APKs; installer `--version`. |
| v1.5.0 | newest `xmart-web-ui` | 23 Nov | Server, web and app set back to v1.1.0 with the live green line removed (see REMOVED-FEATURES.md). |

## Android app

From now on every APK build is also published as its own release `android-v<build>` (next to
`android-latest`), so an older app can be installed again. Builds before this change are in the
GitHub Actions runs (artifact `XMartTrack-apk`, kept for 90 days).

## 2026-11-24: back to the latest version

The tracking problem was the tracker itself (fixed by taking it out and resetting it). Server, web and app
are back on v1.4.0's code, Firebase push is switched on again by the installer when
`/root/firebase-service-account.json` is on the server, and the later installer fixes (swap on small VPS,
`--domain` change, port 443 warning) and the diagnose network section are kept. Called v1.6.0.
The two updates rolled back on 21 Nov (`583f9fb`, `8dcfcba`, see ROLLBACKS.md) are still out.
