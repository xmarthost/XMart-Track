# XMart Track ko Apple App Store par lagana (step by step)

Saara text, icon aur screenshots `docs/appstore/` mein hain (`LISTING.md` mein copy-paste wale jawab).
Build Mac ke baghair GitHub banata aur upload karta hai (`.github/workflows/ios-appstore.yml`).

## Qadam 1: Bundle ID register karna (ek dafa)
1. https://developer.apple.com/account → **Certificates, Identifiers & Profiles** → **Identifiers** → **+**
2. **App IDs** → Continue → **App** → Continue
3. Description: `XMart Track`, Bundle ID: **Explicit** → `site.xmarttrack.app`
4. Capabilities mein **Push Notifications** tick karein → Continue → Register

## Qadam 2: App Store Connect mein app banana
App Store Connect → Apps → **+** → New App:
- Platforms: **iOS**
- Name: **XMart Track** (agar ye naam pehle se kisi ne liya ho to `XMart Track GPS`)
- Primary Language: **English (U.S.)**
- Bundle ID: list se **site.xmarttrack.app** (Qadam 1 ke baad nazar aayega, 1-2 minute lag sakte hain)
- SKU: `xmarttrack-ios`
- User Access: **Full Access** → **Create**

## Qadam 3: API key banana (GitHub ke liye, ek dafa)
1. App Store Connect → **Users and Access** → **Integrations** → **App Store Connect API** → Team Keys
   (pehli dafa "Request Access" dabana padta hai; Account Holder hi kar sakta hai).
2. **+** → Name: `GitHub XMart`, Access: **Admin** → Generate.
3. **Download API Key** → file `AuthKey_XXXXXXXXXX.p8` milegi. **Ye sirf ek dafa download hoti hai**, sambhal kar rakhein.
4. Isi page par **Issuer ID** (lamba code) aur **Key ID** (10 harf) nazar aate hain.
5. Team ID: https://developer.apple.com/account → **Membership details** → Team ID (10 harf).

## Qadam 4: GitHub mein secrets daalna (ek dafa)
GitHub → `xmarthost/XMart-Track` → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

| Name | Value |
|---|---|
| `APPLE_TEAM_ID` | Team ID |
| `ASC_KEY_ID` | Key ID |
| `ASC_ISSUER_ID` | Issuer ID |
| `ASC_KEY_P8` | `.p8` file ko Notepad mein khol kar **poora text** (BEGIN se END tak) |

Ye keys chat mein kabhi paste na karein; sirf GitHub secrets mein.

## Qadam 5: Build upload karna
GitHub → **Actions** → **iOS App Store upload** → **Run workflow** (branch `xmart-web-ui`).
20-40 minute baad build App Store Connect → XMart Track → **TestFlight** mein aa jata hai
(Apple processing mein 10-30 minute aur lagte hain). Email aati hai "build has completed processing".

## Qadam 6: Store page bharna
`docs/appstore/LISTING.md` se copy-paste:
1. **App Information**: Subtitle, Category (Navigation / Business), Age Rating (sab No → 4+).
2. **App Privacy**: Privacy policy URL + data types (table LISTING.md mein).
3. **Pricing and Availability**: Free, countries: sab ya sirf Pakistan.
4. **1.0 Prepare for Submission**:
   - Screenshots: "iPhone 6.9" Display" mein `docs/appstore/screenshots-6.9/` ki 5 tasveerein (order 01→05).
   - Promotional text, Description, Keywords, Support URL, Copyright.
   - **Build** → **+** → GitHub wala build chunein.
   - **App Review Information**: reviewer login (alag `appreview@xmarttrack.site` account, commands OFF) + notes.
5. Upar **Add for Review** → **Submit to App Review**.

Review aam taur par 1-3 din leta hai. Reject ho to email mein wajah hoti hai; wahi screenshot mujhe bhej dein.

## Aage ke updates (GitHub se)
1. Code change → `VERSION` naya number (CLAUDE.md ka rule) → push.
2. GitHub → Actions → **iOS App Store upload** → Run workflow. (Claude bhi `gh workflow run ios-appstore.yml
   --repo xmarthost/XMart-Track --ref xmart-web-ui` se chala sakta hai — sirf jab aap kahen.)
3. App Store Connect → **+ Version** (naya number) → What's New likhein → naya build chunein → Submit.

## Dhyan rakhne wali baatein
- Har upload ka build number pichle se bara hona chahiye; workflow ka run number khud barhta hai.
- Reviewer account aur us ki gaari review ke dauran aur baad mein bhi chalti rahein.
- iPhone par push notifications abhi band hain (sirf Android). Chalu karne ke liye Firebase mein APNs key chahiye
  (LISTING.md ka aakhri hissa).
- Purana `ios.yml` (unsigned IPA, Sideloadly ke liye) waise hi chalta rahega.
