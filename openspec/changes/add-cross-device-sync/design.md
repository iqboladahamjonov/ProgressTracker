## Context

Today each `Doc` (`{ schemaVersion: 2, bars, settings, focusLog }`) lives in `chrome.storage.sync` and `chrome.storage.local` through `ChromeStorageAdapter`. Every bar has a stable `key` and an `updatedAt`, and `mergeDocs` merges by key. Nothing records deletions, so merging two copies can bring back a deleted bar.

The user chose:
- option D (optional end-to-end encrypted sync with an account);
- the backend: Firebase;
- sign-in: email link first, with Google and Microsoft later;
- keys: a passphrase plus a recovery key;
- hosting: EU.

The extension runs as Manifest V3 in Chrome and Edge, and each store gives it a different extension ID.

## Goals / Non-Goals

**Goals:**
- The same bars, Pomodoro history and settings on every signed-in browser and device, including Chrome ↔ Edge.
- The server can't read user content: only ciphertext, opaque record IDs, timestamps and the account email.
- Works offline: local storage stays the source of truth, and sync catches up later.
- Sync is opt-in. Users who don't use it keep today's behaviour, permissions and privacy.
- One sync engine in `packages/core`, reused by the future mobile and desktop shells.

**Non-Goals:**
- Google and Microsoft sign-in buttons (a later change).
- Real-time sync measured in seconds. Polling is enough.
- Sharing bars between different users.
- Server-side features that need plaintext (search, web dashboard, analytics).
- Building the mobile and desktop apps.

## Decisions

### 1. Architecture

```
 view (side panel / popup / tab)            service worker
 ─────────────────────────────              ─────────────────────────────────────────
 App ──save──▶ ChromeStorageAdapter ──────▶ storage.onChanged ─▶ SyncEngine.push()
       ◀─────── onChanged ◀──────────────── SyncEngine.pull() ◀─ alarm "sync" / view open / startup
                                                    │  encrypt / decrypt (core/crypto)
                                                    ▼
                                  Firebase Auth (web-extension build)  +  Firestore Lite (REST)
                                                    │
                                     Firestore (eur3)  users/{uid}, users/{uid}/records/{rid}
```

- **Only the service worker talks to Firebase.** Views ask it to act (sign in, unlock, sign out) through `chrome.runtime` messages, so sign-in state and the data key are handled in one place.
- **`firebase/firestore/lite`** uses REST with no long-lived connection, which suits a service worker that Chrome can stop at any time. It's also much smaller than full Firestore.
- **`firebase/auth/web-extension`** is the Firebase Auth build intended for MV3. It keeps the session in IndexedDB, which the service worker can use.
- **Alternative considered:** full Firestore with real-time listeners. Rejected because MV3 stops idle service workers, so listeners keep dropping.

### 2. Sign-in: email link with a handoff page

1. The user enters an email. The service worker calls `sendSignInLinkToEmail` with `url = https://<project>.web.app/auth/finish` and `handleCodeInApp: true`, and keeps the email in `storage.local`.
2. Clicking the link in the email opens `auth/finish.html` (Firebase Hosting).
3. That page sends the full link to the extension with `chrome.runtime.sendMessage(EXT_ID, { type: 'signin-link', link })`. It tries the Chrome Web Store ID, the Edge Add-ons ID and an optional development ID. The manifest's `externally_connectable.matches` allows only the hosting origin.
4. The service worker checks the link (`isSignInWithEmailLink`), completes it (`signInWithEmailLink`), and tells the views.
5. **Fallback:** if the extension isn't reachable (another browser, a phone), the page shows "Copy sign-in link". The user pastes it into the extension's sign-in screen.

Alternatives considered:
- **A 6-digit code:** needs Cloud Functions on the paid Blaze plan plus an email provider. Rejected for v1.
- **Email and password:** a second secret next to the passphrase. Rejected.

### 3. Keys and encryption (WebCrypto only)

- **Data key (DK):** 256-bit random AES-GCM key, created on the first device. It never leaves a device unwrapped.
- **Passphrase key:** derived from the passphrase with PBKDF2-SHA256, 600,000 iterations (OWASP 2023), with a random 16-byte salt. Stored in `users/{uid}.keys.passphrase` as `{ kdf, iterations, salt, iv, wrapped }`.
- **Recovery key:** 256 random bits, shown once as 13 groups of 4 Crockford-base32 characters. A key derived from it with HKDF wraps the DK again in `keys.recovery`.
- **Key check:** `keyCheck` is a fixed text encrypted with the DK, so a wrong passphrase gives a clear "Wrong passphrase" rather than corrupted data.
- **Records:** AES-256-GCM with a fresh 12-byte IV per write. The additional authenticated data is `uid|rid`, so the server can't swap records between users or IDs.
- **Opaque record IDs:** `rid = base64url(HMAC-SHA256(DK-derived MAC key, "bar:" + key))`. The server never learns bar keys or how many history records belong to which bar.
- **After unlocking:** the DK is kept in `chrome.storage.session` (memory only, cleared when the browser closes) and, if the user ticks "Stay unlocked on this device", also in `storage.local`. That box is ticked by default, so the passphrase is typed once per device. Unticked, the passphrase is asked for again after every browser restart.
- **Alternative considered:** Argon2id via WebAssembly. Not needed: PBKDF2 at 600,000 iterations is built into the browser and only runs during unlock or a passphrase change. Can be revisited.

### 4. Firestore data model and rules

```
users/{uid}
  keys: { passphrase: {...}, recovery: {...} }, keyCheck: {iv, ct}, createdAt, schema: 1
users/{uid}/records/{rid}
  iv, ct (≤ 64 KB), deleted: bool, updatedAt (client ms), deviceId, serverAt: serverTimestamp()
```

- **Record kinds** (inside the ciphertext):
  - `bar` (the Bar JSON)
  - `log` (the per-bar focus log)
  - `settings` (theme and notifications only; the toolbar-click choice stays per browser)
- **Rules:** `request.auth.uid == uid` for every read and write, fields and sizes validated, `serverAt == request.time` enforced. No queries on other users' data.
- **Pull:** `where serverAt > cursor orderBy serverAt limit 200`, paged. The cursor is stored in `storage.local` for each device.
- **Location:** `eur3`, Europe multi-region. Fixed once the project is created.

### 5. Sync algorithm (pure functions in core; I/O in adapters)

- **Local change log:** each local save computes the records that changed (bar, log, settings) against the last pushed hashes, then queues them in `storage.local`. Pushes are batched (up to 500 writes) after a 2-second debounce.
- **Pull:** decrypt each record, then merge:
  - **bar:** the newest `updatedAt` wins, ties broken by `deviceId`;
  - **log:** merged day by day using `mergeFocusLogs`, the larger total per day;
  - **settings:** the newest wins;
  - **deleted:** a deletion marker wins over any older version.

  Apply the result with a single local save, so the views refresh through `onChanged`.
- **Deletion markers:** `Doc.tombstones: { [barKey]: deletedAt }` (schema v3), kept for 90 days.
  - Deleting a bar writes its marker, and the synced record becomes `{ deleted: true }` with no content.
  - `mergeDocs`, Force Sync and Import → Merge all respect markers, which fixes the deleted-bar bug.
  - After 90 days a marker is dropped. A device offline for longer than that may bring a bar back, which is acceptable and documented.
- **When sync runs:**
  - on service-worker start;
  - when a view opens;
  - after every push;
  - from a `sync` alarm every 1 minute while a view is open, and every 15 minutes otherwise.
- **Running timers and Pomodoro on two devices:** state lives in the bar record, so the newest change wins. Each device keeps its own phase alarms, so a signed-in device that isn't being used may also notify when a phase ends. That's a known behaviour; a future option could limit notifications to the device that started the session.

### 6. Permissions and manifest

- `optional_host_permissions`: `https://firestore.googleapis.com/*`, `https://identitytoolkit.googleapis.com/*`, `https://securetoken.googleapis.com/*`. Requested with `chrome.permissions.request` when the user clicks "Turn on sync" (that's the user gesture the request needs). Removed when the user signs out.
- `externally_connectable: { matches: ["https://progress-tracker-prod-apps.web.app/*"] }`.
- The Firebase web config (API key, project ID) is public by design and bundled. The API key is restricted in Google Cloud to the Identity Toolkit, Token Service and Firestore APIs. Access is protected by the security rules.

### 7. Settings and UI

- **Sync off:** "Sync across devices" with an explanation and "Turn on".
- **Turn on:**
  1. Grant the permission.
  2. Enter an email and send the link ("Check your inbox"), with a "Paste link" field as fallback.
  3. **First device:** choose a passphrase (minimum 10 characters, with a strength hint), then show the recovery key. The user must tick "I saved it" before continuing. Then the first upload runs.
  4. **Another device:** enter the passphrase, or use the recovery key instead. Then pull and merge with local data. Local data is never wiped.
- **Sync on:** status ("Synced 2 min ago" / "Offline — will retry" / "Locked — enter passphrase"), Sync now (replaces Force Sync), Change passphrase, Show signed-in email, Sign out, Delete cloud data and account (with a confirmation).

## Risks / Trade-offs

- [Lost passphrase **and** recovery key] → The cloud copy can't be read. "Reset sync" deletes the cloud data and re-uploads from this device. Local data is never affected. The UI says this clearly before any data is uploaded.
- [Firebase free tier: sign-in email quota and Firestore reads/writes] → Polling is modest (one query per minute, only while a view is open). Watch the usage in the Firebase console, and move to the Blaze plan when the user base grows.
- [Email link opened on a different device or browser than the one that requested it] → Firebase asks for the email again. The handoff page offers "Copy sign-in link" to paste into the right browser.
- [Store re-review, more disclosures] → Sync is opt-in with optional permissions. Listings and the privacy policy explain exactly what's sent: email, encrypted blobs, timestamps.
- [The browser vendor's sync and our sync both active] → Our sync merges into local storage, browser sync carries the merged result, and merging by key with deletion markers is idempotent, so the extra round-trips are harmless.
- [Clock skew between devices affects which change wins] → `updatedAt` comes from device clocks. Skew of a few minutes is acceptable for this kind of data. `serverAt` orders pulls only.
- [Phishing or a fake handoff page] → `externally_connectable` accepts only the hosting origin, and the service worker validates every link with `isSignInWithEmailLink` and the project's auth domain.

## Migration Plan

1. Schema v3 adds `tombstones: {}`. The migration from v2 is trivial, and older builds already ignore unknown fields.
2. Ship as 1.1.0 to both stores. Existing users see no permission prompt until they turn sync on.
3. Backend setup (done by the publisher):
   1. Create the Firebase project.
   2. Create Firestore in `eur3`.
   3. Enable Email link sign-in.
   4. Restrict the API key.
   5. Deploy the rules and the hosting page with the Firebase CLI.
   6. Add the Chrome and Edge extension IDs to the hosting page config.
4. **Rollback:** turning sync off (sign out) returns the user to browser-only sync. The deletion markers stay harmless.

## Resolved values (provided by the publisher, 29 Dec 2026)

| Item | Value |
|---|---|
| Firebase project ID | `progress-tracker-prod-apps` (display name: progress-tracker-prod-app) |
| Sign-in landing page | `https://progress-tracker-prod-apps.web.app/auth/finish` (live after the first Hosting deploy) |
| `externally_connectable.matches` | `https://progress-tracker-prod-apps.web.app/*` |
| Chrome Web Store extension ID | `dmehnpaobpcgaombbpfnkljcfcchjkie` |
| Edge Add-ons extension ID | `kikpdgmgbcdkjeibplnpnpkjfegmenon` |

## Open Questions

- Whether to restrict sign-ups (for example to a beta allow-list) at first.
