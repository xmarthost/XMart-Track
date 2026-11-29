# XMart Track ko Google Play par publish karne ka tareeqa (Roman Urdu)

English mein mukammal tafseel: `docs/PLAY-STORE.md`. Copy-paste wali texts: `docs/play/LISTING.md`.

Play ka version alag build hota hai (`XMART_STORE=play`). Is mein GitHub wala self-update nahi hai,
aur location, install-packages, battery aur overlay ki permissions bhi nikali hui hain. Is liye Play ka
koi permission form nahi bharna padega. Build ka target API 36 hai, jo Play ka mojooda minimum hai.

---

## Qadam 1: Play Console account (ek dafa)
1. https://play.google.com/console kholen aur developer account banayen (25 dollar, sirf ek dafa).
2. Shanakht (CNIC/passport) aur phone number verify karen.
3. Account ki qism:
   - **Personal account:** pehli production release se pehle **12 testers ka closed test 14 din tak**
     lagatar chalana zaruri hai.
   - **Organization account** (company, D-U-N-S number ke saath): ye test nahi lagta.
4. Account banate waqt **"trader / non-trader"** poocha jayega. Agar app sirf Pakistan mein hai to
   "non-trader" chun sakte hain.

## Qadam 2: Upload key banana (sab se zaruri, kabhi gum na karen)
VPS par (wahan Java pehle se hai) ye command chalayen:
```bash
keytool -genkeypair -v -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```
- Ye password poochega: ek mazboot password rakhen aur **likh kar mehfooz rakhen**.
- Naam, organization, shehar waghera poochega: apni details likh dein, aakhir mein `yes`.

Phir key ko ek line ke text mein badlen:
```bash
base64 -w0 upload-keystore.jks > upload-keystore.b64
```
- `upload-keystore.jks` file ki backup apne computer, USB ya Google Drive par zaroor rakhen. Gum ho gayi to
  Google se key reset karwane mein kai din lagte hain.
- Ye file ya password **kabhi chat ya code mein na daalen**.

## Qadam 3: Key GitHub mein kahan lagani hai
1. Ye link kholen: https://github.com/xmarthost/XMart-Track/settings/secrets/actions
   (repository → **Settings** → baayen menu **Secrets and variables** → **Actions**).
2. **New repository secret** dabayen, **Name** likhen, **Secret** mein value paste karen, **Add secret**.
   Har row ke liye ye dohrayen:

| Name | Secret (value) |
|---|---|
| `PLAY_UPLOAD_KEYSTORE_BASE64` | `upload-keystore.b64` ka poora text (ek lambi line). VPS par `cat upload-keystore.b64` chala kar copy karen |
| `PLAY_UPLOAD_STORE_PASSWORD` | keytool mein jo password rakha |
| `PLAY_UPLOAD_KEY_ALIAS` | `upload` |
| `PLAY_UPLOAD_KEY_PASSWORD` | wohi password (agar keytool ne alag nahi poocha) |

3. Secrets daalne ke baad VPS se `.b64` file mita dein: `rm upload-keystore.b64`. `.jks` ki backup mehfooz rahe.

## Qadam 4: Play Console mein app banana
**Create app** dabayen:
- Naam: **XMart Track**
- Language: English
- App, Free
- Declarations tick karen

Phir **App content** mein ye sab bharen. Jawab `docs/play/LISTING.md` mein tayyar hain, bas copy karen:

| Hissa | Kya likhna hai |
|---|---|
| Privacy policy | `https://xmarttrack.site/privacy.html` |
| App access | "Some functionality is restricted" → reviewer ka login (Qadam 5) |
| Ads | No |
| Content rating | Questionnaire: Utility; sab sawalon ka jawab No → Everyone |
| Target audience | 18+ |
| Data safety | `LISTING.md` wali table: vehicle location, naam, email, phone, push token; encrypted; delete ho sakta hai |
| Account deletion | App mein Me → Account → Delete, aur web par `https://xmarttrack.site/delete-account.html` |
| News / Government / Financial / Health | No |

**Store listing** mein:
- Short description aur full description `LISTING.md` se copy karen.
- Icon: `docs/play/icon-512.png`
- Feature graphic: `docs/play/feature-graphic-1024x500.png`
- Kam az kam 2 phone screenshots. Behtar hai 4–6: map, gaadi ka card, playback, alerts, dealer portal.

**Developer verification:** Play Console mein package name **`site.xmarttrack.app`** register karen
(2026 se har Play app ke liye zaruri).

## Qadam 5: Google reviewer ke liye login
App mein:
1. Me → **Dealer / Admin portal** → **New customer**:
   - naam `Play Review`, login `playreview@xmarttrack.site`, ek naya mazboot password
   - "Can send commands" **OFF** rakhen
2. Us customer mein → **Give one of my vehicles** → aisi gaadi den jis ka data dikhana theek ho.
3. Ye login aur password Play Console → App access mein likh dein (format `LISTING.md` mein hai).
   Ye account review ke dauran aur baad mein bhi chalta rahe.

## Qadam 6: Pehla AAB banana aur upload karna
1. GitHub → **Actions** → **Google Play (AAB)** → **Run workflow** → track `internal`, status `draft` → Run.
2. 10–15 minute mein build ban jayega. **Releases** mein `play-v1001` jaisi release aayegi, us mein
   `XMartTrack.aab` hogi. Use download karen.
3. Play Console → **Testing → Internal testing** → **Create release**:
   - **Play App Signing** accept karen (Google apni key se sign karega, aap ki upload key se pehchanega)
   - `XMartTrack.aab` upload karen
   - Testers ki email list banayen (apni aur team ki emails)
   - Save → Review → **Start rollout**
4. Testers ko jo link milega us se app install karen aur chala kar dekhen.

Pehli release Play API se nahi ho sakti, is liye ye hamesha haath se upload hoti hai.

## Qadam 7: Closed test aur production
- **Personal account:**
  1. Testing → **Closed testing** → track banayen.
  2. **12 ya ziada testers** add karen (Google Group ya email list). Har tester opt-in link khole aur app install kare.
  3. **14 din lagatar** test chalne ke baad Dashboard → **Apply for production access**.
  4. Approval ke baad Production → Create release → wohi build → rollout.
- **Organization account:** seedha Production → Create release.
- Google ka review aam tor par kuch ghante se 3–7 din leta hai.

## Qadam 8: Aage ke updates GitHub se khud (optional, baad mein)
1. Play Console → **Setup → API access** → Google Cloud project link karen → **service account** banayen.
2. Play Console mein us service account ko app ki "Release" ki ijazat den.
3. Google Cloud mein us ki **JSON key** banayen. Poori JSON file ka text GitHub secret
   **`PLAY_SERVICE_ACCOUNT_JSON`** mein daalen.
4. Phir har naye version ke liye: Actions → **Google Play (AAB)** → track chunen (internal / alpha / beta / production)
   → Run. Build khud ban kar Play par chala jayega.

---

## Dhyan rakhne wali baatein
- **"Aaj publish" ka matlab:** aaj app **Internal / Closed testing** mein ja sakti hai. Personal account par
  **public production** 12 testers aur 14 din ke baad hi khulegi. Ye Google ka qanoon hai, is se bacha nahi ja sakta.
- **Google map tiles:** app Google ke public tile server se naqsha laati hai, jo official API nahi. Review mein
  masla ho sakta hai. Agar Google aitraaz kare to Play version mein free map default kar denge.
- **Google API key** (`app.config.js`): Google Cloud mein is key ko package name `site.xmarttrack.app` aur Play App
  Signing ke SHA-1 tak mehdood kar dein. SHA-1 Play Console → Setup → App signing mein milega.
- **GitHub APK aur Play version** alag keys se sign hote hain. Jis phone par GitHub wali app hai, us se pehle use
  uninstall karna hoga, phir Play se install karen.
- **Subscriptions:** dealer ko paise app ke bahar diye jaate hain (tracking service), is liye Play Billing ki
  zarurat nahi. App ke andar "pay now" jaisa link na lagayen.
