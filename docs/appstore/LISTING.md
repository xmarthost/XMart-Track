# App Store: ready-to-paste answers for XMart Track (iPhone)

Files in this folder:
- `icon-1024.png` – App Store icon, 1024×1024, no transparency (the app itself already has its icon).
- `screenshots-6.9/iphone-01.png … 05.png` – 1320×2868, for "iPhone 6.9" Display" (required).
- `screenshots-6.5/iphone-01.png … 05.png` – 1284×2778, for "iPhone 6.5" Display" if App Store Connect asks for it.
All names, plates and IMEIs in the screenshots are demo data.

## New App form (App Store Connect → Apps → +)
| Field | Value |
|---|---|
| Platforms | iOS |
| Name | XMart Track |
| Primary Language | English (U.S.) |
| Bundle ID | `site.xmarttrack.app` (register it first: Certificates, Identifiers & Profiles → Identifiers → +) |
| SKU | `xmarttrack-ios` |
| User Access | Full Access |

## App Information
- **Subtitle (max 30):** `Live GPS vehicle tracking`
- **Category:** Primary **Navigation**, secondary **Business**
- **Content rights:** No, the app does not contain third-party content
- **Age rating:** answer **None / No** to every question → 4+ (there is no chat, no web browsing, no gambling).
  New 2026 questions: "Does the app share the user's location with other users?" → **No** (only the account's own
  vehicles are shown; the phone's location is not shared).

## Version page (iOS App → 1.0 Prepare for Submission)
- **Promotional text (max 170):**
  `See every vehicle live on the map, replay any trip, and get ignition, overspeed and geofence alerts. Built for car owners, fleets and tracker dealers.`
- **Description:**

```
XMart Track shows your vehicles live on the map from the GPS trackers installed in them.

• Live tracking: the car moves smoothly on the map, with speed, direction, ignition (ACC) and battery voltage
• Journey line: see the whole current trip on the roads, from where the car started
• Playback: replay any day's route with stops, parking time, distance and top speed
• Alerts: ignition on/off, overspeed, alarms and geofence enter/exit
• Geofences: circle or polygon areas, always on, daily, on chosen days or one time
• Several map styles, satellite view and a live traffic layer
• Tracker commands: upload interval, status, location and more
• Reports, trips and fleet overview
• Video cameras: live dash cam view and recordings for supported camera models
• Dealer tools: create customer accounts, give vehicles to customers and manage renewals
• Works with more than 2,000 GPS tracker models

An XMart Track account is required. Your dealer adds your vehicle to your account, or creates the account for you.
```

- **Keywords (max 100):** `gps,tracker,vehicle,car,fleet,tracking,geofence,ignition,alerts,playback,dealer,dashcam`
- **Support URL:** `https://xmarttrack.site`
- **Marketing URL:** `https://xmarttrack.site`
- **Copyright:** `2026 XMart Track`
- **Version:** the number in `VERSION` (the build uploaded by GitHub carries it)

## App Privacy (App Store Connect → App Privacy)
Privacy Policy URL: `https://xmarttrack.site/privacy.html`

"Do you or your third-party partners collect data from this app?" → **Yes**. Then tick:

| Data type | Linked to the user | Used for tracking | Purpose |
|---|---|---|---|
| Location → Precise Location (vehicle GPS from the tracker) | Yes | No | App Functionality |
| Contact Info → Name | Yes | No | App Functionality |
| Contact Info → Email Address | Yes | No | App Functionality |
| Contact Info → Phone Number (alert numbers, optional) | Yes | No | App Functionality |
| Identifiers → User ID | Yes | No | App Functionality |

"Used for tracking" means advertising tracking across other companies' apps: always **No**. No analytics,
no ads, no data sold. The phone's own location is shown on the map only and is not stored.

## Review information (Version page → App Review Information)
Make a customer account only for Apple, with one vehicle that has recent GPS data:
1. App → Business → **New customer**: name `App Review`, login `appreview@xmarttrack.site`, a strong password used
   nowhere else. Rights: Account active ON, "Can send commands" **OFF** (the reviewer must not cut a real engine).
2. Give that customer one vehicle you are fine to show.
3. Sign-in required: **Yes**, user name and password of that account.
4. Notes:

```
Server: https://xmarttrack.site (already filled on the login screen).
Log in with the account above. The Monitor tab shows the account's vehicle on the map; tap it for
details, playback, alerts and geofences. Vehicles are added to customer accounts by their dealer.
Account deletion: Me → Account & Security → Delete my account.
The app reads vehicle positions from GPS trackers; it does not track the phone in the background.
```

Keep the account and its vehicle working during review and for later updates.

## Export compliance
The app sets `ITSAppUsesNonExemptEncryption = NO` (only HTTPS), so App Store Connect does not ask again.

## Known limits of the iPhone version
- Push notifications are Android-only for now. iPhone push needs an APNs key uploaded to Firebase
  (Firebase console → Project settings → Cloud Messaging → Apple app configuration) and an iOS app in
  that Firebase project; then `registerPush` in `mobile/src/state/push.js` can be enabled for iOS.
