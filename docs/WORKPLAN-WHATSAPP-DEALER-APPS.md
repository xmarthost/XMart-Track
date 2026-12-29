# Workplan: WhatsApp (official API) + dealer apps

Owner's request, 29 Dec 2026. Work happens on branch `claude/whatsapp-official`; nothing is built as
APK or sent to a store until every step is tested and the owner says "APK banao".

## Already done earlier (no work needed)

- **Vehicle limit per dealer** (v2.30.0): Add/Edit dealer -> "Vehicle limit" (e.g. 500 or 1000; 0 = no
  limit). It counts every vehicle of the dealer's whole chain (their sub-dealers and customers too).
  Adding one more vehicle past the limit is refused.
- **Dealer can make more dealers** (v2.30.0): Add/Edit dealer -> "Can create sub-dealers". A dealer can
  never give a right they do not have themselves. Also "Customers can have sub-customers".

## Step 1: WhatsApp server core

1. One WhatsApp setup per account: the main account (ours) and any dealer we connect. Kept on the
   server only; tokens encrypted, never shown again in the browser.
2. Each setup chooses: **XMart Sender** (scan the WhatsApp at xmartsender.com) or **Official** (Meta
   WhatsApp Business API through Chatwoot), or Off.
3. Who gets what:
   - a dealer with their own setup: their customers' alerts go from the dealer's WhatsApp;
   - our official WhatsApp is used only for our own customers (not under a dealer), so switching it
     on never starts messages for the dealers' customers;
   - XMart Sender keeps working as today (also for dealers without their own setup), unless switched off.
4. 11 message templates in Urdu and English with emojis and a "View on map" button: engine on, engine
   off, overspeed, geofence in, geofence out, alarm, tracker offline, tracker online, moving, stopped,
   "alerts connected" (test / welcome).
5. "Submit templates" sends them to Meta for approval; "Refresh" shows approved / pending / rejected
   (with Meta's reason).
6. Sending through Chatwoot (inbox), delivery ticks back through the Chatwoot webhook, a send log,
   retries, no duplicates, each alert type on/off, minimum gap per vehicle.

## Step 2: Settings -> WhatsApp page (website, administrator)

Choose Main account or a dealer; fill the fields; Test Chatwoot / Test Meta; templates list with
status; alert types on/off; send a test; log.

## Step 3: Dealer's own app (e.g. PK Tracks)

- The dealer's app is our app with their name, logo and colours, logging in to the **same server and
  database**. Nothing has to be copied or synced: a customer added in their app, our app or the website
  is the same account everywhere, under that dealer.
- iPhone customers of that dealer use the XMart Track app from the App Store.
- Needed from the dealer: app name, logo, colours. Needed once in Firebase: add an Android app with the
  dealer's package name (for notifications), then the new google-services.json.
- A manual build (GitHub) makes the dealer's APK; Play Store later, on the dealer's own Play account.

## Step 4: Testing, then ask

Server tests and checks, website build, app checks, version number and notes. Then ask the owner:
"APK banaun?". Only after yes: release + VPS command. Stores only when the owner says.

## What the owner does (not code)

- Meta: add a payment card (WhatsApp Manager -> Payment settings).
- Chatwoot: a separate user "XMart Track System" (Agent, inbox 2 only) and its access token.
- Meta: a separate system user "XMart Track App" with only the XMart Track WhatsApp account; its token.
- Type the tokens yourself in Settings -> WhatsApp (never in chat).
- Chatwoot webhook: the URL the WhatsApp page shows; events message_created and message_updated.
