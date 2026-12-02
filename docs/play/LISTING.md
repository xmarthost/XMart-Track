# Google Play: ready-to-paste answers for XMart Track

Files in this folder: `icon-512.png` (app icon), `feature-graphic-1024x500.png` (feature graphic).
Screenshots: take 4–8 from the phone (Monitor map with a car, vehicle card, playback, alerts, geofence,
commands). Phone screenshots 1080×2400 are fine. Hide real addresses or numbers if wanted.

## Main store listing
- **App name:** XMart Track
- **Short description (max 80):** Live GPS vehicle tracking with ignition alerts, playback and geofences.
- **Category:** Maps & Navigation (or Auto & Vehicles). **Tags:** vehicle tracking, fleet, GPS tracker.
- **Full description:**

```
XMart Track shows your vehicles live on the map from GPS trackers installed in them.

• Live tracking: the car moves smoothly on the map, with speed, direction, ignition (ACC) and battery voltage
• Journey line: see the whole current trip on the roads, from where the car started
• Playback: replay any day's route, with stops skipped
• Alerts: ignition on/off, overspeed, alarms and geofence enter/exit, as app notifications, SMS and messages
• Per-vehicle alert numbers: each family member gets the alerts of their own car
• Geofences: circle or polygon areas, always on, daily, on chosen days or one time
• Several map styles, satellite view and a live traffic layer
• Tracker commands: upload interval, status, location, fuel cut and more, over the internet or by SMS
• Reports, trips and fleet overview
• Dealer portal: dealers create customer accounts, give vehicles to customers and manage each vehicle's subscription
• Works with more than 2,000 GPS tracker models

An XMart Track account is required. Your dealer adds your vehicle to your account, or creates the account for you.
```

- **Contact details:** a support email (required, shown publicly), optional phone and website
  `https://xmarttrack.site`.
- **Privacy policy:** `https://xmarttrack.site/privacy.html`

## App content (Policy → App content)
| Section | Answer |
|---|---|
| Privacy policy | `https://xmarttrack.site/privacy.html` |
| App access | **All or some functionality is restricted** → add the reviewer login (see below) |
| Ads | No, the app has no ads |
| Content rating | Questionnaire: category "Utility, Productivity, Communication or Other"; answer No to violence, sexual content, gambling, etc.; users interact: No (no chat between users) → rated Everyone / 3+ |
| Target audience | 18 and over |
| News app | No |
| COVID-19 app | No |
| Data safety | see below |
| Government app | No |
| Financial features | No |
| Health | No |
| Account deletion | Yes, users can delete their account in the app; web link `https://xmarttrack.site/delete-account.html` |

### Reviewer login (App access)
Make a customer account only for Google, with one vehicle on it:
1. App → Me → **Dealer portal / Admin portal** → **New customer**: name `Play Review`, login `playreview@xmarttrack.site`,
   a strong password (not used anywhere else). Rights: Account active ON, "Can send commands" **OFF** (so the
   reviewer cannot cut a real vehicle's fuel).
2. Open the customer → **Give one of my vehicles** → choose a vehicle you are fine to show (it should have recent GPS data).
3. Play Console → App content → **App access** → "All or some functionality is restricted" → Add instructions:

```
Login: playreview@xmarttrack.site
Password: ********
Server: https://xmarttrack.site (already filled on the login screen)
Steps: log in → Monitor shows the vehicle on the map → tap it for details, playback, alerts and geofences.
Vehicles are added to customer accounts by their dealer, so the account already has a vehicle.
```
Do not make this user an administrator or dealer. Keep the account and its vehicle working while the app is reviewed
(also later: Google re-checks updates with the same login).

## Data safety form
**Does the app collect or share user data?** Yes. **Encrypted in transit?** Yes (HTTPS).
**Can users request deletion?** Yes (in the app and at `https://xmarttrack.site/delete-account.html`).

| Data type | Collected | Shared | Optional? | Purpose |
|---|---|---|---|---|
| Location → Precise location (vehicle GPS from the tracker) | Yes | No | Required | App functionality |
| Personal info → Name | Yes | No | Required | Account management |
| Personal info → Email address (login) | Yes | No | Required | Account management |
| Personal info → Phone number (login or alert numbers) | Yes | Yes (SMS / WhatsApp gateway, only to deliver alerts) | Optional | App functionality |
| Device or other IDs (push token) | Yes | Yes (Google Firebase, to deliver notifications) | Optional | App functionality |

The app does not collect the phone's own location, contacts, photos, files, health, financial or browsing data,
and does not use data for ads or analytics.

## Permissions (Play version)
`INTERNET`, `POST_NOTIFICATIONS`, `VIBRATE`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` only. No location,
background location, install-packages, battery-optimisation or overlay permissions, so no permission
declaration forms are needed.

## Graphics (upload in Main store listing)

- App icon: `docs/play/icon-512.png` (512×512, 32-bit PNG)
- Feature graphic: `docs/play/feature-graphic-1024x500.png`
- Phone screenshots (1080×1920, upload in this order): `docs/play/screenshots/phone-01.png` … `phone-05.png`.
  The map on the playback picture is a drawing (no real vehicle or place); all names in the pictures are demo data.
