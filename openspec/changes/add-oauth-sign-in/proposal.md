## Why

Cross-device sync (1.1.0) signs users in only with an emailed link. In testing, those emails arrived in the spam folder, and every new device needs a trip to the inbox. Most users already have a Google or Microsoft account in Chrome or Edge, and one-click sign-in removes the email step completely. It also matches what users expect from the "Google and Microsoft sign-in later" note in the roadmap.

## What Changes

- **Sign-in buttons:** "Continue with Google" and "Continue with Microsoft" next to the email field in Settings → Sync across devices. Email-link sign-in stays available.
- **The browser's sign-in window:** the extension opens Google's or Microsoft's sign-in page through `chrome.identity.launchWebAuthFlow`, which works in both Chrome and Edge. It receives an OpenID Connect ID token and signs in to Firebase with `signInWithCredential`. No pop-up or redirect pages from Firebase are needed, because the extension-specific Firebase Auth build doesn't support them.
- **Minimal data:** only the `openid email` scopes are requested. No profile picture, contacts, or any Google or Microsoft data beyond the email address.
- **One account per person:**
  - The Firebase user (and so the encrypted data) stays the same whichever method is used.
  - If the email already belongs to an account that uses another method, the user is guided to sign in with that method once. The two methods are then linked.
  - Settings shows the "Connected sign-in methods" and can add or remove one, keeping at least one.
- **Permissions:** adds `identity` as an **optional** permission, requested together with the sync host permissions when the user clicks a sign-in button. Users who don't use sync still see no new permission.
- **External setup (done by the publisher):**
  - **Google:** an OAuth web client with the Chrome and Edge redirect URLs, and the OAuth consent screen in production with branding.
  - **Microsoft:** a Microsoft Entra app registration (personal and work/school accounts) with the same redirect URLs.
  - **Firebase:** both providers enabled.
- **Docs:** PRIVACY.md (Google/Microsoft as sign-in providers, email only), store justifications for `identity`, Help text, and `firebase/SETUP.md` steps. Release as **1.2.0**.

## Capabilities

### New Capabilities
<!-- None: this extends the existing sync account capability. -->

### Modified Capabilities
- `sync-account`:
  - adds Google and Microsoft sign-in, account linking and connected-methods management;
  - "Opt-in sync" also requests the optional `identity` permission;
  - email-link sign-in stays as one of the methods.
- `chrome-extension`: the permission rule allows the optional `identity` permission.
- `store-publication`: the privacy policy and listing cover Google and Microsoft as sign-in providers.

## Impact

- **Code:**
  - `apps/extension/src/sync/`: OAuth flow (PKCE-free implicit ID-token flow with nonce), credential sign-in, linking, provider list;
  - `packages/ui/src/SyncSettings.tsx`: buttons and connected methods;
  - manifest.
- **Unchanged:** the sync engine, the encryption and the Firestore rules. Accounts are identified by the Firebase uid, which linking keeps the same.
- **External accounts:**
  - a Google Cloud OAuth client and consent screen in the same project;
  - a Microsoft Entra ID app registration (free, under a Microsoft account);
  - both review steps run outside the code: Google brand verification, and optionally Microsoft publisher verification to avoid the "unverified" label.
- **Stores:** both review again because of the new optional permission.
