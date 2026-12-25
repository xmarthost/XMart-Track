# Plan: dash cam recordings ko alag storage mein mehfooz karna (approval ke liye)

Status: **sirf plan hai, kaam abhi shuru nahi kiya.** Aap ki approval ke baad banega.

## 1. Abhi kya hota hai

- Camera (H20P / H18P) apne memory card par recording karta rehta hai. Card bhar jaye to purani recording
  khud mit jati hai (loop recording). 64 GB card par 4 camera ho to aam tor par 2 se 4 din ki recording hoti hai.
- App ke **Playback** tab mein jab recording chalate hain, to server camera ko kehta hai "card se yeh hissa
  bhejo". Camera SIM ke data se live bhejta hai aur server sirf aage pass karta hai. **Server par kuch save
  nahi hota.**
- Iske masle:
  - gaari offline ya band ho to recording nahi milti;
  - har dafa dekhne par SIM ka data lagta hai;
  - card chori, kharab ya overwrite ho jaye to recording khatam.

## 2. Hum kya chahte hain

Zaroori recordings camera se nikal kar **alag storage** mein rakhi jayen (VPS ki disk par nahi). App ka Playback
unhein wahin se chalaye, chahe gaari offline ho. Purani files apne aap mit jayen (jaise 30 din baad).

## 3. Camera se file nikalne ke 2 tareeqe

| Tareeqa | Kaise | Fayda | Nuqsan |
|---|---|---|---|
| **A. Camera khud FTP par upload kare** (JT/T 1078 command 0x9206) | Server camera ko FTP address, user aur password ke saath kehta hai "yeh file upload karo" | Camera poori file seedhi FTP par bhejta hai. Server par load kam hai aur file asal quality mein aati hai. | Yeh H20P par test karna hoga. Kuch camera apne format (.264 / .avi) mein bhejte hain, unhein MP4 banana padega. |
| **B. Server playback ko record kare** | Server camera se recording mangwata hai (jaise abhi Playback chalta hai) aur aate hue video ko file mein likh leta hai | Har camera par chalta hai, kyunke yeh pehle se kaam kar raha hai | Recording utne hi time mein aati hai jitni lambi hai (10 minute ki recording 10 minute leti hai). Server ka internet bhi lagta hai. |

Plan: pehle **A** H20P par test karein. Na chale to **B** fallback ho.

## 4. Storage ke options

### Jo lag sakte hain

| Option | Muft? | Kaise judega | Raye |
|---|---|---|---|
| **Aap ka cPanel hosting (FTP account)** | Haan (pehle se hai) | Camera seedha cPanel FTP par upload kar sakta hai (tareeqa A). Server "rclone" se files list aur stream karega. | Shuru ke liye theek hai. Dhyan rahe: cPanel mein aksar file count (inode) ki had hoti hai. Hosting ki terms mein video ka storage mana bhi ho sakta hai. Speed shared server jitni hogi. FTPS (encrypted) on rakhein. |
| **cPanel SSH / SFTP** | Haan | VPS par "sshfs" se cPanel ka folder disk ki tarah mount hoga. Server files wahan rakhega. | Integration sab se aasaan hai. Lekin camera khud SFTP nahi karta, is liye file pehle VPS par aayegi aur phir aage jayegi. |
| **Cloudflare R2** | 10 GB muft, download hamesha muft | S3 API, rclone / Java se | Streaming ke liye behtareen: app seedha R2 se video chala sakta hai (signed link), VPS ka bandwidth nahi lagta. 10 GB ke baad $0.015/GB/mahina. |
| **Backblaze B2** | 10 GB muft | S3 API | $6.95/TB/mahina. Stored data ka 3 guna download muft hai. |
| **Hetzner Storage Box BX11** | Nahi (kam qeemat) | FTP, FTPS, SFTP, Samba | 1 TB, takreeban €3.20/mahina, traffic unlimited. Camera ka FTP seedha is par ja sakta hai. Paid mein sab se sasta aur seedha option hai. |

### Jo nahi lagane chahiye

- **Google Drive, OneDrive, Mega, Dropbox (muft wale):** in ki API par video stream karne ki rate limits hain aur terms bhi rokti hain. Camera in par seedha upload bhi nahi kar sakta.
- **"Unlimited free storage" wali websites:** kabhi bhi band ho sakti hain aur data ka koi bharosa nahi.
- **Sirf FTP se live stream:** FTP file rakhne ke liye hai. Chalane (stream) ke liye server ya R2 ka HTTPS link chahiye.

## 5. Mera mashwara

1. **Shuru mein:** aap ka **cPanel FTP** (muft, pehle se hai), sirf zaroori recordings ke liye.
2. **Jab gaariyan barhein:** **Hetzner Storage Box** (1 TB ~€3.2) ya **Cloudflare R2** (agar app seedha cloud se chalana ho).
3. Code **rclone** par banega. Is liye baad mein storage badalna sirf settings ka kaam hoga, code dobara nahi likhna padega.

## 6. Kya kya save ho (data ka hisaab)

4 camera ki 24 ghante recording bohat bhaari hai: smooth quality mein ek camera ~115 MB/ghanta. 4 camera aur
8 ghante drive ka matlab ~3.7 GB roz, aur itna hi SIM data. Is liye:

- **Khud se:** sirf alarm wali recordings (SOS, jhatka/collision, AI alarms: neend, phone, etc.), alarm se 15 sec
  pehle aur 15 sec baad, sirf us camera ki.
- **Haath se:** app mein "Cloud mein save karein" button. Customer ya dealer waqt chun kar recording save kare.
- **Rakhne ki muddat (retention):** dealer har customer ke liye set kare (7 / 30 / 90 din). Us ke baad file khud mit jaye.

## 7. App aur website mein kya badlega

- Playback tab mein do hisse:
  - **Memory card:** jo abhi hai.
  - **Cloud:** save shuda recordings, date aur camera ke hisaab se. Gaari offline ho tab bhi chalengi.
- Har recording ke saath ek chhoti tasveer (thumbnail), tareekh aur waqt, camera aur alarm ka naam.
- Download aur share ka button.
- Admin panel mein storage ki setting: FTP / SFTP / R2 ka address, user aur password (password sirf server par
  rahega), aur kitna storage istemal hua.

## 8. Kaam ke marhale

1. H20P par command 0x9206 (camera ka FTP upload) test karna, aur yeh dekhna ki file kis format mein aati hai.
2. Server: FTP receiver, MP4 mein badalna (ffmpeg remux), storage par bhejna (rclone), recordings ki list database mein.
3. Alarm par khud save hona, aur "Cloud mein save karein" button.
4. App aur website mein Cloud playback, thumbnail aur download.
5. Retention (purani files mitana) aur storage ka hisaab admin panel mein.

## 9. Aap ke faisle (approval)

1. Storage: cPanel FTP se shuru karein, ya seedha Hetzner / R2?
2. Kya save ho: sirf alarm clips aur button wali recording (mera mashwara), ya kuch aur?
3. Retention default: 30 din theek hai?

Sources:
- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Backblaze B2 pricing](https://www.backblaze.com/cloud-storage/pricing)
- [Hetzner Storage Box BX11](https://www.hetzner.com/storage/storage-box/bx11/)
- JT/T 1078 standard: [chinesestandard.net](https://www.chinesestandard.net/PDF-EN/JTT1078-2016EN-P16P-H13422H-484598.pdf)
