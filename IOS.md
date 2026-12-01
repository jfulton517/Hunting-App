# HuntCoach for iPhone (App Store)

HuntCoach ships to the App Store as a native iPhone app built with [Capacitor](https://capacitorjs.com).
The same web app is bundled inside a native shell (`ios/`), so it opens instantly, works with no
signal, and uses native location and Apple push notifications. The website keeps working as before.

## What's in the repo

| Path | What it is |
|---|---|
| `capacitor.config.json` | App ID `io.github.jfulton517.huntcoach`, name, splash and status bar |
| `ios/` | The Xcode project (iPhone only, portrait, iOS 16+) |
| `ios/App/App/Info.plist` | Permission messages for location, camera, photos and compass |
| `ios/App/App/App.entitlements` | Push notifications |
| `ios/ExportOptions.plist` | How the build pipeline uploads to App Store Connect |
| `.github/workflows/ios.yml` | Builds on a GitHub Mac and uploads to TestFlight |
| `store/` | App icon (1024), launch image, App Store screenshots and listing text |
| `public/privacy.html`, `public/support.html` | Privacy policy and support pages (required URLs) |
| `supabase/functions/delete-account` | In-app account deletion (required by Apple) |

## 1. Apple Developer account (one time)

1. Enroll at <https://developer.apple.com/programs/> ($99/year). An individual account is fastest;
   a business account needs a free D-U-N-S number first.
2. In **Certificates, Identifiers & Profiles → Identifiers**, add an App ID:
   - Bundle ID: `io.github.jfulton517.huntcoach`
   - Capability: **Push Notifications**
3. In **App Store Connect → Apps → +**, create the app: name **HuntCoach**, the bundle ID above,
   SKU `huntcoach`, primary language English (U.S.).

## 2. Build pipeline (no Mac needed)

The workflow builds the app on GitHub's macOS machines, signs it automatically, and uploads it
to TestFlight.

1. **App Store Connect → Users and Access → Integrations → App Store Connect API → +**
   Create a key with the **Admin** role (automatic signing needs it). Download the `.p8` file
   (you can only download it once). Note the **Key ID** and the **Issuer ID**.
2. Find your **Team ID** at developer.apple.com → Account → Membership details.
3. In GitHub: **repo Settings → Secrets and variables → Actions → New repository secret**:
   - `APPLE_TEAM_ID`: your Team ID
   - `ASC_KEY_ID`: the key ID
   - `ASC_ISSUER_ID`: the issuer ID
   - `ASC_KEY_P8_BASE64`: the `.p8` file base64-encoded
     (Mac: `base64 -i AuthKey_XXXX.p8 | pbcopy`, Windows PowerShell:
     `[Convert]::ToBase64String([IO.File]::ReadAllBytes("AuthKey_XXXX.p8"))`)
4. **Actions → iOS → TestFlight → Run workflow**, and enter the version (e.g. `1.0.0`).
   Each run gets the next build number automatically. Pushing a tag like `ios-v1.0.1` also works.
5. The build appears in App Store Connect → TestFlight after Apple finishes processing it
   (usually 10–30 minutes). Add yourself and friends as testers and install it with the
   **TestFlight** app.

### Building on your own Mac instead

```bash
npm ci
npm run ios:sync     # build the web app and copy it into ios/
npm run ios:open     # opens Xcode
```
In Xcode: select the **App** target → Signing & Capabilities → pick your team. Run on your
iPhone, or **Product → Archive → Distribute App → App Store Connect**.

## 3. Push notifications through Apple (one time)

The alert sender (`supabase/functions/send-alerts`) sends iPhone-app alerts through Apple's push
service. It needs an APNs key:

1. developer.apple.com → **Keys → +** → enable **Apple Push Notifications service (APNs)**.
   Download the `.p8` (separate from the App Store Connect key). Note its **Key ID**.
2. Supabase → Project Settings → Edge Functions → **Secrets**, then add:
   - `APNS_KEY`: the full contents of the `.p8` file
   - `APNS_KEY_ID`: that key's ID
   - `APNS_TEAM_ID`: your Team ID
   - `APNS_BUNDLE_ID`: `io.github.jfulton517.huntcoach`

Web/Home Screen alerts keep working through web push as before.

## 4. App Store listing

Everything to paste is in `store/listing.md`. You also need:

- **Privacy policy URL**: <https://jfulton517.github.io/Hunting-App/privacy.html>
- **Support URL**: <https://jfulton517.github.io/Hunting-App/support.html>
  (add your support email in `public/support.html` first: replace `SUPPORT_EMAIL`)
- **Screenshots**: `store/screenshots/` (6.9-inch iPhone, 1320 × 2868). Retaking a few on your
  phone from the TestFlight build, with your own stands and a good day's forecast, looks best.
- **App Privacy** answers: see `store/listing.md`.
- **Sign-in for the reviewer**: create a test account and give its email/password in
  *App Review Information*, so Apple can see the account features.

Then **Add for Review → Submit**. Reviews usually take a day or two.

## Updating the app later

- **Web changes:** they go live on the website when merged, as today.
- **iPhone app:** it bundles the web app, so run the workflow again with a new version number,
  test it in TestFlight, then submit that build for review.
