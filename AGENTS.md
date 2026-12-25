# SignalDeck Release & Update Policy

Always publish SignalDeck updates through the built-in **Hybrid OTA** pipeline instead of asking the user to manually visit release websites:

1. **Web / UI / Logic / Bugfix updates (default — zero APK rebuild):**
   - Bump `"version"` in `package.json` (semver patch/minor).
   - Run `npm run build`.
   - Commit and push to `main`. `ota-web.yml` publishes `SignalDeck-web.zip` + `ota-manifest.json` straight to `ota-web-latest`, which phones check directly.
   - Do **not** touch `android/app/build.gradle` `versionCode` for web-only changes so `minNativeVersionCode` stays satisfied for live OTA.

2. **Native Android changes only (`android/**`, `AndroidManifest.xml`, Capacitor plugins/permissions):**
   - Bump `package.json` `"version"` and `android/app/build.gradle` (`versionCode`, `versionName`).
   - Build signed release APK (`assembleRelease` using `../android-release-keys/signing.properties`), verify cert SHA-256 (`c996d151...88aa2a`), upload to `turantoprakbilge/DeckApps` latest release and update `deck-apps-hub/docs/versions.json` (`apkSha256`, `minNativeVersionCode`) so existing installs get the one-tap in-app APK updater banner.
