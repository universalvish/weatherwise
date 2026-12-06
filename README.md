# Weatherwise

Weatherwise is a responsive weather website and installable PWA, with shared native Android/iOS and Windows desktop builds.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev` and open the local URL printed by Vite.

The forecast and city search use Open-Meteo and do not require an API key. The Gemini weather assistant is optional: add your own Gemini API key under **Settings**. It is stored in this browser/device and sent directly to Google when you ask a question. Do not enter a key on a shared device.

## Website and installable PWA

Run `npm run build` to create the production site in `dist`. The included Vercel configuration builds and serves this directory; connect the project to your Vercel account to publish it. The PWA can be installed from a supported browser. Weather alerts are local and are checked while the app is open.

## Windows desktop

Run `npm run build:windows` to create a Windows NSIS installer in `release`. Windows signing and Microsoft Store submission require your own signing certificate and developer account.

## Android and iOS

Install the Android Studio SDK for Android builds. On a Mac with Xcode and CocoaPods for iOS:

1. Add the native projects once: `npx cap add android` and `npx cap add ios`.
2. Run `npm run cap:sync` after web changes.
3. Open the project with `npx cap open android` or `npx cap open ios`, then build and sign it in Android Studio or Xcode.

App Store and Google Play submissions require your developer accounts, signing credentials, store listings, and final review. Local alerts use the native notification permission; background remote push is not configured.

## Notes

- Location search and forecasts need an internet connection.
- Weather alerts are based on the forecast available to the app and do not run a background monitoring service.
- Vercel and app store accounts are not connected in this project; build artifacts must be uploaded from your accounts.
