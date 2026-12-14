# XMart Track — new web dashboard promo video (prompt and storyboard)

Prompt used to make the YouTube promo of the new web design (the "New UI", the default web layout
since v2.22). Keep it with the project so the video can be made again after big changes.

## 1. The prompt

> Make a complete, professional YouTube promo video for the **XMart Track** web dashboard (new
> design). Full HD **1920 × 1080, 16:9, 30 fps**, about **2 minutes 30 seconds**.
>
> Story: open in space with GPS satellites sending signals to a vehicle on the Earth (Pakistan,
> Lahore); zoom from the Earth into the city and into the XMart Track website. Then show, with real
> screen recordings of the website (demo data only, no real customer names, numbers or places of
> people):
> 1. **Live tracking**: many vehicles moving smoothly on real Lahore roads, the status counts
>    (moving, stopped, idle, offline), choosing a vehicle, the details panel, follow mode.
> 2. **One search box**: vehicle name, IMEI, SIM or customer.
> 3. **Playback**: choose a vehicle and "Yesterday", the route coloured by speed, parking pins,
>    the player at high speed, the speed graph and the trip list.
> 4. **Trip report**: addresses shown by themselves, the Google Maps button, then **Export → PDF**
>    and show the finished PDF (XMart title, summary, table, totals). Mention Excel too.
> 5. **Alerts**: an alert in the **Alarm Console**, and the same alerts arriving on a phone by
>    **WhatsApp** and by **SMS** from **XMart Track** (ignition on, overspeed, geofence exit, engine
>    cut), in the real XMart message format.
> 6. **Fleet dashboard** and **Objects** list (counts, expiring subscriptions).
> 7. A quick grid of other strengths: engine cut-off by command, geofences, dealer and customer
>    accounts, Android and iOS app, Pakistan time, alerts on WhatsApp / SMS / app.
>
> End with the XMart Track logo, "Start tracking today" and **xmarttrack.site**.
>
> Style: clean and modern, brand teal (#007080) with white, dark navy for the space scenes; short
> English captions (large, readable on a phone), a soft animated mouse pointer with click ripples,
> smooth zooms into the part of the screen that matters, quick cross-fades between scenes, an
> upbeat corporate background track that fades in and out. No voice-over (captions carry the
> story, so it works with the sound off). Never show real phone numbers, e-mails or other
> companies' brands; WhatsApp and SMS are shown as simple generic phone chat screens.
>
> Deliver: MP4 (H.264 High, yuv420p, closed GOP of 15, 2 B-frames, ~10 Mbps VBR, faststart) with
> AAC-LC 48 kHz stereo 384 kbps, as YouTube recommends; plus a 1280 × 720 thumbnail.

## 2. Research notes

- YouTube recommended upload settings: MP4, moov atom at the front, H.264 progressive High profile,
  2 consecutive B-frames, closed GOP of half the frame rate, CABAC, 4:2:0, about 8 Mbps for 1080p
  at 30 fps (VBR, higher is fine), AAC-LC 48 kHz, 384 kbps stereo
  (support.google.com/youtube/answer/1722171).
- Product video structure that works: hook in the first seconds → the problem → the product in
  action (a few strong features, not every button) → proof → one clear call to action; demo part
  usually 40–90 s; most viewers watch muted, so captions carry the message.

## 3. Storyboard (≈ 2:30)

| # | Time | Scene | On screen | Caption |
|---|------|-------|-----------|---------|
| 1 | 0:00–0:09 | Space | Stars, Earth, 3–4 GPS satellites orbiting, signal beams meet on a car pin over Pakistan | "Every vehicle. Every road. Every second." |
| 2 | 0:09–0:14 | Logo | XMart Track logo builds up, tagline | "XMart Track — GPS Fleet Tracking" / "The new web dashboard" |
| 3 | 0:14–0:20 | Problem | Kinetic text questions | "Where is my vehicle right now?" "Who drove it last night?" "How fast? Where did it stop?" |
| 4 | 0:20–0:24 | Into the website | Earth zooms into Lahore → browser window | "All the answers. One screen." |
| 5 | 0:24–0:50 | Live tracking | Fleet moving on the map, status box, click a vehicle, details panel, follow | "Live tracking — smooth, every few seconds" · "Moving, stopped, idle, offline at a glance" · "Speed, ACC, battery, GPS, today's km" |
| 6 | 0:50–0:58 | Search | Type an IMEI in the single search box | "One search: vehicle, IMEI, SIM or customer" |
| 7 | 0:58–1:20 | Playback | Yesterday's route coloured by speed, P pins, play at 16x, graph | "Playback any day" · "Route coloured by speed, every stop marked" |
| 8 | 1:20–1:34 | Trip report | Trips table, addresses, Maps button | "Trip reports with real addresses" · "One click to Google Maps" |
| 9 | 1:34–1:44 | PDF | Export → PDF, PDF page slides in | "Export to PDF or Excel — ready to share" |
| 10 | 1:44–2:06 | Alerts | Alarm Console, then phone: WhatsApp chat from XMart Track, SMS inbox from XMart Track | "Instant alerts on WhatsApp, SMS and the app" |
| 11 | 2:06–2:16 | Dashboard | Fleet dashboard and Objects list | "Your whole fleet in numbers" |
| 12 | 2:16–2:24 | Strengths | Icon grid | Engine cut-off · Geofences · Dealer & customer accounts · Android & iOS · Pakistan time · 24/7 |
| 13 | 2:24–2:32 | Call to action | Logo, website | "Start tracking today — xmarttrack.site" |

## 4. How it was produced

- Demo server on the developer machine with invented vehicles driving on real Lahore roads (road
  shapes taken from OpenStreetMap map data), map: OpenFreeMap.
- Screen scenes recorded with Playwright in Chromium at 1920 × 1080 (frame stream), with an
  injected mouse pointer; motion scenes (space, logo, phones, captions) made as HTML/CSS
  animations and recorded the same way; music made by a small synthesizer script (no third-party
  music, so no copyright claims); edited and encoded with ffmpeg.
