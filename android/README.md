# Bharat Education Center - Android app (Android Studio project)

Ye ek simple Android app hai jo portal ko WebView me kholti hai (live link se). Site update karoge to app me apne aap naya dikhega, APK dobara nahi banani.

**Dhyan:** ye project maine bina Android SDK ke likha hai, isliye pehli baar Gradle sync par koi chhota version warning aa sakta hai. Aisa ho to "Sync Now" / "Upgrade" dabao, ya error mujhe bhej do.

## Kya milta hai
- App ka naam, logo wala icon aur dark splash screen
- Net na ho to "No internet" screen + Try again button
- Back button se pichhle page par jana
- Teacher ke Excel import / photo upload ke liye file picker
- PDF report seedha phone ke Downloads me save hoti hai aur khul jaati hai
- Roz ka reminder (IST time), app band ho tab bhi aata hai, phone restart ke baad bhi chalta hai
- Instagram jaise bahar ke links phone ke browser/app me khulte hain

## Pehle kya chahiye
1. Android Studio (Koala 2024.1 ya naya) - https://developer.android.com/studio
2. Internet (pehli baar Gradle aur libraries download hongi)

## APK banane ke steps
1. Android Studio kholo > **Open** > ye `android` folder chuno > OK.
2. Neeche "Gradle sync" chalega, 2-10 minute. Khatam hone do. (JDK 17 apne aap use hota hai.)
3. **Portal ka link badalna ho** to `app/src/main/java/com/bhartiedu/portal/Config.kt` me `PORTAL_URL` badlo. Abhi: `https://gujaratijat.github.io/lat/`
4. Upar menu: **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. Khatam hone par neeche "APK(s) generated" aayega > **locate** dabao. File: `app/build/outputs/apk/debug/app-debug.apk`
6. Is APK ko WhatsApp / Drive se students ko bhej do.

## Students ke phone me install
1. APK file kholo > "Install". Pehli baar phone puchega "Unknown sources / Install unknown apps" - **Allow** karo (Chrome ya WhatsApp ke liye).
2. Install ke baad app icon "Bharat Education Center" naam se aayega.
3. App me ek baar login karo. Daily reminder ke liye Results page > **Daily reminder** card me time chuno > **Turn on**. Android 13+ par notification allow karo.

## Asli (release) APK - Play Store ya clean install ke liye
1. **Build > Generate Signed App Bundle / APK** > **APK** > Next.
2. **Create new...** keystore banao (password aur file ko safe jagah rakho, kho gaya to update nahi de paoge). Next.
3. Build Variant: **release** > Finish. File: `app/release/app-release.apk`.
4. Play Store par daalna ho to wahi menu me **Android App Bundle (.aab)** chuno. Play Console me ek baar ka lagbhag $25 fee lagti hai.

## Zaroori baatein
- Android 10 (API 29) ya naya phone chahiye.
- iPhone par APK nahi chalta. Wahan Safari me link kholo > Share > **Add to Home Screen**.
- Package: `in.bhartiedu.portal` (app id). Code package `com.bhartiedu.portal` hai kyunki Kotlin me `in` shabd reserved hai.
- Reminder sirf "samay ho gaya" batata hai; ye nahi dekhta ki goal poora hua ya nahi.
- `gradlew` file is folder me nahi hai. Android Studio apne aap Gradle 8.7 download kar leta hai (gradle-wrapper.properties dekho).

## Files
- `app/src/main/java/com/bhartiedu/portal/MainActivity.kt` - WebView, back, file picker, bridge (setReminder, saveFile, retry)
- `Reminder.kt`, `ReminderReceiver.kt`, `BootReceiver.kt` - roz ka reminder
- `Config.kt` - portal ka link
- `app/src/main/assets/offline.html` - no-internet screen
- `app/src/main/res` - icons, splash, colors, theme
