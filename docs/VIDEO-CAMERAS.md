# Video cameras (H20P 4CH, H18P) – setup

Both cameras use JT/T 808 (2013 or 2019, the server accepts both) for location and JT/T 1078 for video. Location goes to port **5015**; the
camera sends video to port **5263** only when someone opens Video (the server tells it where).
They are set up over the camera's own WiFi, not by SMS. Use the server **IP**, not a domain.

**A camera that was on WanWay (IOPGPS) needs no reset.** The camera keeps 4 server slots. WanWay often
locks slot 1 (status "Online/locked" or "Offline/locked" in Configuration Status - a locked slot cannot be
changed). Leave that slot and put XMart Track in a free slot (Server 2); the camera then reports to both.
If slot 1 is not locked, it can simply be replaced. Do not factory reset: the reset command is not
published by WanWay and a reset may bring back the WanWay settings. No SMS server command is published
for these cameras either (WanWay trackers use `SERVER,0,IP,PORT,0#`, but this is not confirmed for
H18P/H20P and WanWay firmware is known to ignore it when the server is locked).
H18P: the ID that the camera sends is its **JTID / terminal number** (12 digits, IOV VT -> Configuration -> Vehicle -> JTID;
not the IMEI on the box and not the "Device ID" line). H20P: confirmed on a live camera (2026-12-24) that it sends its
**IMEI** (15 digits, the WiFi name) with protocol 2019 when Device Number and Device ID on the Platform page are the IMEI.
The IMEI of the vehicle in XMart Track must be the number the camera sends.

## H20P 4CH (MDVR / AI dashcam)
1. Phone WiFi: join the camera WiFi (name = IMEI), password `12345678`.
2. Browser: `http://192.168.1.1:442/set` → **Platform**
   - Main Server Address: server IP
   - Main Server Port: `5015`
   - Main Protocol Type: `2019`
3. **Dial**: APN of the SIM (Jazz `jazzconnect.mobilinkworld.com`, Zong `zonginternet`, Telenor `internet`,
   Ufone `ufone.internet`) → Save. The camera restarts.
   - Device Number and Device ID: the camera IMEI
4. In XMart Track add the vehicle with model **H20P 4CH Video**; as IMEI enter the camera IMEI.
   Check the Status page: Dial YES, Signal above 0 and the center connected (Signal 0: 4G antenna or SIM).
   AI settings (ADAS/DMS) are at `http://192.168.169.1/set`.

## H18P (2 built-in cameras + 1 AHD)
1. Vehicle ACC on, wait about 1 minute. Phone: mobile data **off**, join `WWAP-xxxx`, password `12345678`.
2. App **IOV VT** → Login → Configuration → **Vehicle**: note the **JTID** (12 digits).
3. Configuration → **Platform**: Server 1 locked (WanWay)? Use **Server 2**: Enable, server IP, port `5015`,
   protocol JT808-2013 (or 2019), platform type 808 standard → **Preservation** (Save).
4. Configuration → **Network** → APN of the SIM → Preservation.
5. Configuration Status → **Platform**: XMart Track's server shows **Online** within 1-2 minutes.
6. Add the vehicle with model **H18P Video** and the JTID as IMEI (or edit the IMEI of the vehicle).

## Using it
- App: vehicle → **Video** (first button): live 2 x 2, Smooth 360p / HD 720p, photo, record, full screen;
  **Playback** tab = recordings on the memory card; **Photos & clips**.
- Website: camera icon in the vehicle list; vehicle details → **Video**: panel next to the map.
- Another JT/T 1078 camera: choose model "JT1078 Video camera", or add the vehicle attribute
  `videoChannels` = number of cameras.
- If times of recordings look shifted, the camera's time zone differs from the server's `decoder.timezone`
  (UTC): set the camera to GMT+0, or the vehicle attribute `decoder.timezone`.
- Sound (v2.29.0): live video and recordings are asked with sound. The camera's sound (G.711A/U, G.726, HiSilicon
  ADPCM, AAC or MP3; a HiSilicon 4-byte header is removed) is turned into AAC 16 kHz by ffmpeg (one process per
  watched camera, installed by install.sh) and put into the HLS pieces next to the picture. The app and website start
  muted: tap the speaker. No sound while unmuted: check the server log for "sound" lines (codec, or "needs ffmpeg"),
  and in the camera's own settings (`http://192.168.1.1:442/set`) that audio recording / audio for the channel is on
  and the camera has a microphone (AHD cameras without a mic have no sound).
- Ignition (v2.29.0): dash cams are often wired with ACC on constant power, so they always say ACC ON and a parked car
  showed Idle for hours. For video cameras the server now decides engine ON from the charging voltage (above 13.2 V,
  26.4 V for trucks) or movement in the last 5 minutes; ACC OFF from the camera is always trusted; the camera's own value
  is kept as `accWire`. Vehicle setting "Ignition (engine ON / OFF)" (attribute `xm.ignitionFrom` = `acc` or `auto`)
  switches back to the ACC wire, e.g. when the camera's ACC wire is on a switched fuse. Best fix on the car: put the
  camera's ACC wire on a fuse that has power only with the key ON (test with a meter: 0 V with the key OFF).

## SMS

The H18P answers `SERVER,0,IP,PORT,0#` and `TIMER,T1,T2#` with SET OK, and `PARAM#`, `STATUS#`, `IMEI#` with
"Instruction error". In a real test the SERVER command did not bring the camera to our server, so use the WiFi
setup above. The manual has no SMS command list and no reset command.

## Video does not start
Some cameras (the H20P we tested) mark every video frame as a P frame. Since v2.27.4 the server finds the start
pictures (H.264 IDR/SPS, H.265 IRAP/VPS/SPS) in the video itself, puts SPS, PPS and the picture sent one by one
together, and keeps the frames of each camera apart when a camera sends several cameras over one link.
The server log shows `Video device <id> CH<n>: receiving (H.264)` and `first key frame, video starts`;
`no key frame in 250 frames` means the camera sends no start picture.

## AI alarms with photos (H20P and other JT/T 808 active safety cameras)

- The camera reports driver camera (DMS) alarms: tired/sleeping, yawning, phone, smoking, not looking at the
  road, driver not in seat, camera covered, seat belt; and road camera (ADAS) alarms: collision warning,
  leaving the lane, too close, pedestrian, obstacle, faster than a road sign.
- When an alarm has photos, the server asks the camera (0x9208) to upload them to port **5269**
  (protocol `jt808attachment`, 0x1210 / 0x1211 / "01cd" data / 0x1212 -> 0x9212). The push notification
  waits up to 60 seconds for the first photo and then shows it inside the notification (Android); without a
  photo it comes anyway. The photo is in the alert details in the app and in Video -> Photos & clips.
- Camera side: H20P web page -> Platform -> "AI Attachment" ON; a memory card must be in the camera.
- Alarm photos have a long random file name and open without login (so the phone can show them in the
  notification); other media files still need a login.
- Number of cameras: the server asks the camera (0x9003) on every connection and the app and web show
  only that many video tiles. A number set by hand in the vehicle's "videoChannels" attribute wins.

## Cameras shown (v2.30.0)
A dash cam reports how many cameras it can take (H20P: 4), not how many are plugged in. The app and website hide
a channel when the camera reports "video signal lost" for it (location extra 0x15, bit per channel, attribute
`videoLoss`) or when the server found it without a picture: 30 s after Video was opened, that channel sent nothing
while another camera of the vehicle did. Those channels are kept in `media.path/camera-channels.json`
(API `GET api/stream/{deviceId}/channels`, `POST .../channels/reset`). "Show all cameras" under the video tries
all again; a hidden channel that sends a picture comes back by itself. The vehicle attribute `videoChannels`
still sets the number by hand.

## Recording storage (v2.32.0)
Website (admin) → Settings → Integrations → **Recording storage (dash cam videos)**:

| Storage | Port | Host | User |
|---|---|---|---|
| Storage Box (SFTP) | 23 | `uXXXXXX.your-storagebox.de` | `uXXXXXX` (switch on "SSH support" in the Storage Box settings) |
| cPanel FTP | 21 | `ftp.yourdomain.com` | the FTP account (`name@yourdomain.com`) |
| cPanel SSH / SFTP | 22 (or the host's SSH port) | the server name | the cPanel user |

- **Test connection** logs in, makes the folder, writes and deletes a small file. **Save storage** stores it;
  the password stays in `media/recording-storage.json` (only root can read it) and is never sent to browsers.
- What is saved: the **Record** button on a camera, and (switch "Save every playback") every memory-card
  playback that is watched. When it ends, the server turns it into MP4 (index at the front, so it starts at
  once), uploads it to `<folder>/<IMEI>/<date>/`, and deletes it from the server disk.
- Playing: the clip list (app: Video → Photos & clips; website: video panel) shows saved ones with a cloud
  mark; they play straight from the storage through the server (`GET api/stream/{id}/saved/{name}`, seeking
  works). FTP uses TLS when the server offers it.
- Old recordings are deleted after the set days (0 = keep). If the storage cannot be reached, the
  recording stays on the server and the log says why.
