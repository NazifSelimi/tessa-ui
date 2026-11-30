# Tessa mobile app (iPhone + Android)

The app is the Tessa shop packed inside a real app (Capacitor). The shop's code
lives in `src/` as always. One change there updates the website and both apps.

- App name: **Tessa**. App ID (bundle ID / package name): **mk.tessa.app**
- `android/` holds the Android Studio project. `ios/` holds the Xcode project.
- The app talks to the same API as the website.

## What the app has

- Your own icon and splash screen (green with the white TESSA logo). Phones open it upright only.
- Android back button works. On the home page it closes the app.
- A red "No internet" bar in mk / en / shq.
- Google/Facebook sign-in opens in a browser sheet and comes back to the app.
  Google blocks sign-in inside apps, so this is needed.
- Links like `mk.tessa.app://product/12` and `https://tessa.mk/...` open the right page.
- Links people share from inside the app point to tessa.mk, not to the app.
- **Delete my account** under My account. Apple and Google require this.
  Name, email, phone and address are wiped and the person is signed out everywhere.
  Orders stay for the books. Admins can't delete themselves.
- Push notifications are ready but **OFF** (`VITE_PUSH_ENABLED=false`). See "Push" below.

## The API part (tessa-api, branch `feature/mobile-app`)

1. The API accepts the app.
2. Sign-in comes back to the app.
3. `DELETE /api/v1/auth/account` deletes an account.
4. `POST/DELETE /api/v1/devices` saves a phone's push token. It needs a new table, so run `php8.4 artisan migrate`.

**Merge it to staging and deploy it before you test the app.** Without it, Google
sign-in and "Delete my account" will not work in the app.
Test first on your Mac: `php artisan test --filter MobileAppApiTest`.

## Build a test app (staging data)

On your Mac, inside `tessa-ui` on branch `feature/mobile-app`:

```bash
npm install
npm run mobile:staging      # builds the shop for staging.tessa.mk and copies it into both apps
```

**Android** (free [Android Studio](https://developer.android.com/studio)):
```bash
npm run mobile:android      # opens Android Studio
```
Plug in an Android phone (with USB debugging on) and press ▶ Run.

**iPhone** (Xcode, free from the Mac App Store):
```bash
npm run mobile:ios          # opens Xcode
```
In Xcode: click **App** → **Signing & Capabilities** → pick your team (Apple Developer account).
Plug in an iPhone and press ▶ Run.

After any change to the shop, run `npm run mobile:staging` again.

## Build the store version (real tessa.mk data)

Only once the shop features are on production:
```bash
npm run mobile:prod
```
- **Android:** in Android Studio go to Build → Generate Signed App Bundle → create a *keystore*.
  **Back up the keystore file and password.** Without them you can never update the app.
  Upload the `.aab` to Google Play Console. Start with "Internal testing".
- **iPhone:** in Xcode, choose "Any iOS Device", then Product → Archive → Distribute → App Store Connect.
  Then use TestFlight first.
- Raise the version number for each new upload. Android: `versionCode` in `android/app/build.gradle`.
  iPhone: Version/Build in Xcode.

## Store checklist

- [ ] App name, short description and full description (mk + en + shq)
- [ ] Screenshots: iPhone 6.9" and 6.5", and an Android phone (at least 2 each)
- [ ] Privacy policy link: `https://tessa.mk/privacy`
- [ ] Apple "App Privacy" form and Google "Data safety" form.
      The app collects name, email, phone, address and order history. It does no tracking and no ads.
- [ ] **Test account for the reviewers** on production (email + password), written in the review notes
- [ ] Support email: tessa@tessa.mk
- [ ] Category: Shopping. Age rating questionnaire.
- [ ] Apple review note: "Shop for professional hair care. Sign in with the test account. Delete account is under My account."
- [ ] Google Play: content rating, target audience, and the "App access" test account

## Push notifications (later)

1. Create a free Firebase project. Add an Android app `mk.tessa.app`.
   Download `google-services.json` into `android/app/`.
2. Apple: create an APNs key (Certificates → Keys) and upload it to Firebase.
   In Xcode, add the **Push Notifications** capability.
3. Set `VITE_PUSH_ENABLED=true` in `.env.mobile-staging` / `.env.mobile` and rebuild.
4. The server still needs code to **send** messages (order shipped, offers). That is not built yet.

Don't switch it on before step 1. Without Firebase, the Android app crashes when it asks for push.
