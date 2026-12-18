# Video cameras (H20P 4CH, H18P) – setup

Both cameras use JT/T 808-2019 for location and JT/T 1078 for video. Location goes to port **5015**; the
camera sends video to port **5263** only when someone opens Video (the server tells it where).
They are set up over the camera's own WiFi, not by SMS. Use the server **IP**, not a domain.

## H20P 4CH (MDVR / AI dashcam)
1. Phone WiFi: join the camera WiFi (name = IMEI), password `12345678`.
2. Browser: `http://192.168.1.1:442/set` → **Platform**
   - Main Server Address: server IP
   - Main Server Port: `5015`
   - Main Protocol Type: `2019`
3. **Dial**: APN of the SIM (Jazz `jazzconnect.mobilinkworld.com`, Zong `zonginternet`, Telenor `internet`,
   Ufone `ufone.internet`) → Save. The camera restarts.
4. In XMart Track add the vehicle with model **H20P 4CH Video**; as IMEI enter the Device ID / terminal
   number shown on the Platform page (often the IMEI).
   AI settings (ADAS/DMS) are at `http://192.168.169.1/set`.

## H18P (2 built-in cameras + 1 AHD)
1. Phone WiFi: join `WWAP-xxxx`, password `12345678`.
2. App **IOV VT** → Platform → Server 1: server IP, port `5015`, protocol JT808-2019.
3. Network → APN of the SIM → Save.
4. Add the vehicle with model **H18P Video** and the Device ID shown in the app.

## Using it
- App: vehicle → **Video** (first button): live 2 x 2, Smooth 360p / HD 720p, photo, record, full screen;
  **Playback** tab = recordings on the memory card; **Photos & clips**.
- Website: camera icon in the vehicle list; vehicle details → **Video**: panel next to the map.
- Another JT/T 1078 camera: choose model "JT1078 Video camera", or add the vehicle attribute
  `videoChannels` = number of cameras.
- If times of recordings look shifted, the camera's time zone differs from the server's `decoder.timezone`
  (UTC): set the camera to GMT+0, or the vehicle attribute `decoder.timezone`.
- Sound: the video is requested without sound (saves data); the mute button is there for later audio support.
