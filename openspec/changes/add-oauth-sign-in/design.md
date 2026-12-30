## Context

Sync 1.1.0 runs Firebase Auth from `firebase/auth/web-extension` inside the MV3 service worker. That build supports `signInWithCredential`, email link and custom tokens. It does **not** support `signInWithPopup` or `signInWithRedirect`: those need Firebase's hosted handler page and a window, which a service worker doesn't have.

The extension has two published IDs:

| Store | Extension ID |
|---|---|
| Chrome Web Store | `dmehnpaobpcgaombbpfnkljcfcchjkie` |
| Microsoft Edge Add-ons | `kikpdgmgbcdkjeibplnpnpkjfegmenon` |

Local unpacked builds get yet another ID. The Firebase project is `progress-tracker-prod-apps`, with Firestore in eur3. Data belongs to the Firebase uid, so whatever method a user signs in with must lead to the same uid.

## Goals / Non-Goals

**Goals:**
- One-click sign-in with Google or Microsoft in Chrome **and** Edge, from the side panel, popup or tab.
- No new install-time permission; `identity` is optional, like the sync host permissions.
- Same account and encrypted data whichever method is used; linking instead of duplicate accounts.
- Request only `openid email`.

**Non-Goals:**
- Apple, GitHub or other providers.
- Using Google or Microsoft APIs beyond sign-in (Drive, Graph, calendars).
- Replacing the sync passphrase. Sign-in identifies the user; the passphrase still protects the data (end-to-end encryption stays).
- `chrome.identity.getAuthToken`. It's Chrome-only and tied to the browser profile; Edge doesn't support it.

## Decisions

### 1. Flow: `launchWebAuthFlow` + OIDC ID token + `signInWithCredential`

```
view (click) ──permissions.request(identity + sync origins)──▶ granted
     │ message 'oauth' {provider}
     ▼
service worker
  nonce = random 32 bytes; state = random
  url = <provider authorize endpoint>?client_id=…&response_type=id_token
        &scope=openid%20email&redirect_uri=chrome.identity.getRedirectURL()
        &nonce=sha256(nonce)&state=…&prompt=select_account
  chrome.identity.launchWebAuthFlow({ url, interactive: true })
     ▼  https://<ext-id>.chromiumapp.org/#id_token=…&state=…
  check state; credential = provider.credential({ idToken, rawNonce: nonce })
  signInWithCredential(auth, credential)  →  same continuation as the email link
  (look up the account: needs-setup or locked or ready)
```

- **Endpoints:**
  - Google: `https://accounts.google.com/o/oauth2/v2/auth`
  - Microsoft: `https://login.microsoftonline.com/common/oauth2/v2.0/authorize` (personal **and** work/school accounts)
- **Redirect URL:** `chrome.identity.getRedirectURL()` returns `https://<extension-id>.chromiumapp.org/`. Edge supports `launchWebAuthFlow` with the same scheme. **Verify in the spike (task 1.1).**
- **The nonce** ties the ID token to this request (Firebase checks `rawNonce`), and **the state** guards against a mixed-up response.
- **Why the implicit ID-token flow and not a code exchange with PKCE:** a code exchange needs a client secret for confidential web clients, which an extension can't keep. Firebase only needs the ID token. No access or refresh tokens for Google or Microsoft are ever stored.
- **Alternatives considered:**
  - The landing page using the full Firebase SDK with a popup, then handing over a credential. That adds a page hop and two Firebase sessions, so it's rejected unless the spike fails.
  - Custom tokens through Cloud Functions. That needs the paid Blaze plan, so it's rejected.

### 2. Microsoft with Firebase

Firebase's `microsoft.com` provider accepts `OAuthProvider('microsoft.com').credential({ idToken, rawNonce })`. It's configured in Firebase with the Entra app's client ID and secret; the secret stays in Firebase and is never in the extension.

**Risk:** support for Microsoft through `signInWithCredential` with an ID token **must be confirmed in the spike (task 1.2)**. If it isn't supported, fall back to an OIDC provider: Firebase **Identity Platform** "OpenID Connect" provider `oidc.microsoft`, configured for the Microsoft issuer, which accepts ID tokens. Identity Platform's free tier covers up to 50,000 monthly active users, so it fits the current budget.

### 3. Google client

Use the **Web client** that Firebase created automatically for Google sign-in (Google Cloud → Credentials → "Web client (auto created by Google Service)"). Add these **Authorized redirect URIs**:
- `https://dmehnpaobpcgaombbpfnkljcfcchjkie.chromiumapp.org/`
- `https://kikpdgmgbcdkjeibplnpnpkjfegmenon.chromiumapp.org/`
- the developer's unpacked ID

The client ID is public and is bundled in `config.ts` next to the Firebase config. Because the client belongs to the same project, Firebase accepts its ID tokens without extra allow-listing.

**OAuth consent screen:**
- external, publishing status **In production**;
- app name "Progress Tracker", logo, home page and privacy policy URLs;
- authorized domain `progress-tracker-prod-apps.web.app`;
- scopes `openid` and `email` only.

These scopes don't need Google's sensitive-scope verification. Showing the logo needs brand verification, usually a few days, which can run in parallel with the work.

### 4. Account linking (one account per email)

Firebase Auth's default setting, "one account per email address", stays on.

- **Signing in with a method new to an existing email:** for example, the account was created with an email link and the user now clicks Google. Firebase either:
  - links it automatically, when Google vouches for a Gmail address; or
  - throws `auth/account-exists-with-different-credential`.

  On that error, the extension keeps the pending credential in memory (`OAuthProvider.credentialFromError`). It asks the user to sign in once with the method they used before, then calls `linkWithCredential(user, pending)`. The uid stays the same, so the data and keys are unchanged.
- **Connected sign-in methods (Settings, sync on):** shows `user.providerData` (Email link / Google / Microsoft), plus "Connect Google" / "Connect Microsoft" (`linkWithCredential` after an OAuth flow) and "Disconnect" (`unlink`). Disconnecting is disabled for the last remaining method.
- **Email shown:** the Firebase user's email, the same as today.

### 5. Permissions

- `optional_permissions: ["identity"]`, requested in the same `chrome.permissions.request` as the sync origins when a sign-in button is clicked (it has to happen inside the click). The email path doesn't need it.
- No new host permissions: `launchWebAuthFlow` opens the provider pages itself, and the Firebase calls already use `identitytoolkit.googleapis.com`.
- Sign out removes `identity` along with the sync origins.

### 6. UI

```
Sync across devices
  [ Continue with Google ]  [ Continue with Microsoft ]
  ──────── or ────────
  Email [________________]  [Send sign-in link]
```

- Errors are mapped to plain messages:
  - closed window: "Sign-in was cancelled";
  - `access_denied` from Microsoft work accounts: "Your organisation's administrator must allow this app";
  - linking needed: "This email already uses <method>. Sign in with it once to connect <new method>."
- The landing page and the email flow are unchanged.

## Risks / Trade-offs

- [Microsoft ID-token credential not accepted by the Firebase `microsoft.com` provider] → Spike first (task 1.2). The fallback is the Identity Platform OIDC provider (Decision 2).
- [Edge `launchWebAuthFlow` redirect behaviour differs from Chrome] → Spike in Edge (task 1.1) before building the UI. Edge redirect URIs are registered separately.
- [Work or school Microsoft accounts blocked by tenant policy (admin consent)] → A clear message; personal accounts and email link still work. Microsoft publisher verification (MPN) reduces "unverified app" warnings and is optional.
- [Google brand verification pending] → Sign-in works before verification; until then the consent screen shows no logo.
- [Each new unpacked/dev ID needs another redirect URI] → Documented in SETUP.md. The store builds have fixed IDs.
- [Users confuse sign-in with the passphrase] → The UI keeps "Sign in" and "Sync passphrase" as separate steps, with a one-line explanation that the passphrase encrypts the data and Google or Microsoft can't read it.

## Migration Plan

1. Existing 1.1.0 users who signed in with an email link see nothing new. They can connect Google or Microsoft in Settings.
2. Ship 1.2.0 to both stores, with a justification for the optional `identity` permission.
3. **Rollback:** remove the buttons. Linked Firebase accounts still work with an email link.

## Open Questions

- Whether to show "Continue with Microsoft" only in Edge and "Continue with Google" only in Chrome. The proposal shows both everywhere.
- Microsoft publisher verification now or later (it requires a Microsoft Partner Network ID).
