# Step-by-step: PDF report, PWA (phone me install) aur Android APK

## 1. Files kahan rakhni hain (GitHub repo gujaratijat/lat)
Is zip ki ye files/folders repo ke **root** me daalo (jahan index.html hai), purani same-naam files replace karo:

| Nayi/badli | Kaam |
|---|---|
| `js/pdf.js` (nayi) | Weekly / Monthly PDF report |
| `js/pwa.js` (nayi) | Install button + daily reminder |
| `js/i18n-p6.js` (nayi) | Gujarati text |
| `css/p6.css` (nayi) | chhoti styling |
| `sw.js`, `manifest.webmanifest` (nayi) | PWA |
| `icons/` (nayi) | app icons |
| `js/kill.js`, `js/t-reports.js`, `js/s-results.js`, `index.html` (badli) | jodne ke liye |

`android/` folder repo me daalna zaroori nahi; wo aapke laptop par Android Studio me khulta hai (README: `android/README.md`).

Commit karke push karo. 1-2 minute baad site update ho jaati hai (GitHub Pages).

## 2. PDF report kaise nikaalein
**Teacher:** Reports page > "Student progress report (PDF)" card > student chuno > **Weekly PDF** ya **Monthly PDF** > tareekh/mahina chuno > (chaho to Teacher's remark likho) > **Download PDF**. PDF seedha download hoti hai, print window nahi khulti.
**Student:** Results page > "My progress report (PDF)" > Weekly / Monthly.

PDF me: logo, student ki detail, hazri (din-wise P/T/A), tests ki table, streak + best streak, points, level, words, kamzor topics, teacher ka remark. Lambi hone par agla page apne aap banta hai.

Dhyan: Level, best streak jaisi cheezein tab dikhengi jab database me wo data ho; nahi ho to "--" ya 0 aata hai, error nahi.

## 3. PWA - phone/laptop par app jaisa install
1. Chrome me site kholo (https://gujaratijat.github.io/lat/).
2. **Android Chrome:** menu (3 dots) > **Install app** / "Add to Home screen". Ya Results page ke Daily reminder card me **Install app** button.
3. **Laptop (Chrome/Edge):** address bar ke daayen taraf install icon > Install.
4. **iPhone:** Safari > Share > **Add to Home Screen**.
Install ke baad icon home screen par aata hai aur app alag window me khulti hai. Net kam ho to bhi site kholne par pichhli copy dikhti hai (data ke liye net chahiye).

## 4. Daily reminder (web)
Results page > **Daily reminder** card > time (IST) > **Turn on reminder** > notification Allow.
- Ye tab kaam karta hai jab app/site khuli ya background me ho. Kuch phones par Chrome band hone par bhi "periodic sync" se aa jata hai, par ye pakka nahi hai.
- **Band app par pakka reminder** ke liye server se push bhejna padta hai (Supabase edge function + scheduled job). Ye abhi nahi bana hai. Uski jagah **Android app (neeche)** phone ke alarm se pakka reminder deti hai.

## 5. Android APK
`android/README.md` follow karo. Short me:
1. Android Studio me `android` folder **Open** karo.
2. Sync khatam ho to **Build > Build APK(s)**.
3. `app-debug.apk` students ko bhejo; "Unknown sources" allow karke install.
4. App me Results > Daily reminder > time chuno > Turn on (phone ka alarm use hota hai).

APK me wahi live portal khulta hai, to site update karne par APK dobara nahi banani. Portal ka link badalna ho to `Config.kt` me.

## 6. Nahi ho paya / limits (sach)
- Android project maine compile nahi kiya (yahan Android SDK nahi hai). Sync me chhota warning aa sakta hai.
- Android 10 se purane phones par APK install nahi hogi (PWA chalegi).
- iPhone par APK nahi banti; sirf PWA.
- Reminder abhi sirf "time ho gaya" batata hai.

## 7. Agar purana portal "kill.js" ki wajah se reload karta rahe
`js/kill.js` ab sirf purane service worker/cache hataata hai; naya `sw.js` aur `bec-*` caches rakhta hai. Phir bhi koi problem ho to browser me site data clear karke dobara kholo.
