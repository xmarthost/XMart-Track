# Reply to App Review (Guideline 2.1 – Information Needed)

Apple asked (Dec 2026) for a screen recording and 7 answers. Paste the text below in
App Store Connect → App Review → the message → **Reply to App Review**, attach or link the screen recording,
and also paste it into **App Review Information → Notes** of the version (Apple asks for both).

```
Hello App Review team,

Thank you for the review. Here is the information you asked for.

1. Screen recording
The screen recording from a physical iPhone (latest iOS) is attached / at this link: [VIDEO LINK].
It starts from launching the app and shows: login with the demo account, the vehicle list and live map,
vehicle details, route playback, alerts, geofences, trips, reports and the account deletion flow
(Me > Account & Security > Delete my account). The app has no user-generated content and no paid content.
[If the login screen shows "Create account":] It also shows account registration.

2. Purpose and audience
XMart Track is the companion app for GPS trackers installed in cars, motorcycles, buses and trucks.
Vehicle owners, fleet operators and tracker dealers use it to see where their vehicles are in real time,
replay past trips, and get alerts (ignition on/off, overspeed, geofence enter/exit). It helps owners
recover stolen vehicles, check how vehicles are used, and manage a fleet from the phone.

3. How to use the main features
Sign in with the demo account in App Review Information (the server address https://xmarttrack.site is
already filled in). The account has a vehicle with a GPS tracker.
- Monitor tab: list of vehicles with status (moving, idle, parked, offline). Tap "Map" to see them on the map.
- Tap a vehicle: details (speed, ignition, address, last update) and buttons for Playback, Geofence,
  Trips and Share.
- Playback: choose a day to replay the route with stops.
- Alerts tab: ignition, overspeed and geofence events.
- Me tab: Reports, Fleet Overview, account settings, privacy policy, and Account & Security > Delete my account.
Sending commands to the tracker is turned off for the demo account so a real vehicle is not affected.

4. External services
- XMart Track server (https://xmarttrack.site), our own server: accounts, vehicles and GPS positions.
- GPS tracker devices installed in the vehicles send their positions to that server.
- Map tiles: OpenFreeMap / Google Maps; street addresses: Google Geocoding API.
- Alerts by SMS / WhatsApp are sent by our server through an SMS gateway (outside the app).
The app uses no AI services, no payment processors and no third-party sign-in.

5. Regional differences
The app works the same in all regions. Our customers are mainly in Pakistan, so the default time zone
is Pakistan time.

6. Regulated industry
The app does not operate in a highly regulated industry and does not include protected third-party material.
Users only see vehicles that belong to their own account.

7. In-App Purchase
The app has no In-App Purchases and sells nothing. The GPS tracker hardware and the tracking service are
sold and installed by our dealers outside the app; the app only shows the data of the trackers.

Best regards,
XMart Track
```

## How to make the screen recording (iPhone)
1. Install the app from **TestFlight** on an iPhone with the latest iOS.
2. Control Center → **Screen Recording** (add it in Settings → Control Center if missing) → start.
3. Go to the Home Screen and open XMart Track (the recording must start with launching the app).
4. Log in with the demo account → vehicle list → Map → open the vehicle → details → Playback (play a day) →
   Geofence → Trips → Alerts tab → Me → Reports → Me → Account & Security → **Delete my account** → show the confirmation
   dialog → press **Cancel** (or delete a separate test account, not the demo account).
5. If the login screen has "Create account", show creating a test account too.
6. 2–4 minutes is enough. Hide real customer names if any appear (use the demo account).
7. Upload: attach the video in the reply, or put it on YouTube as **Unlisted** / Google Drive (anyone with the link)
   and paste the link.
