## Why

Progress Tracker syncs only through the browser's own sync storage: Chrome syncs through a Google account, Edge through a Microsoft account. So data never moves between Chrome and Edge, between unpacked installs, or to the planned mobile and desktop apps. The only bridge is manual JSON export and import. Users want the same bars and focus history on every browser and laptop they use, without giving up the "we can't read your data" promise.

## What Changes

- **Opt-in "Sync across devices"** in Settings. Browser sync stays the default and nothing changes for users who don't turn it on.
- **Sign-in:** Firebase Authentication with an **email link** (passwordless). The link opens a small page on Firebase Hosting that hands the sign-in to the extension; pasting the link into the extension also works. Google and Microsoft sign-in are planned for a later change.
- **End-to-end encryption:**
  - A random data key encrypts every synced record on the device (AES-256-GCM) before upload.
  - The data key is stored on the server only in wrapped (encrypted) form. One copy is protected by a **sync passphrase** (PBKDF2-SHA256, 600,000 iterations), the other by a printable **recovery key**.
  - The server never sees bar names, notes, values or history.
- **Sync engine in `packages/core`, shared by all platforms:**
  - Bars, Pomodoro history and settings become separate encrypted records with opaque IDs.
  - Changes are pushed after each local save and pulled on startup, when a view opens, and periodically.
  - When two devices change the same record, the newest change wins. Focus history is merged day by day.
  - **Deletions leave a marker**, which also fixes Force Sync and Import → Merge bringing back deleted bars.
- **Account management:** sign out (local data is kept), change passphrase, recover with the recovery key, reset sync (if both are lost), and delete the account and all cloud data.
- **Backend:** a Firebase project with Cloud Firestore in an EU location (`eur3`), security rules that give each user access only to their own documents, and the email-link landing page on Firebase Hosting.
- **Extension:**
  - **BREAKING (permissions):** adds `optional_host_permissions` for the Firebase endpoints. They're requested only when the user turns on sync.
  - Adds `externally_connectable` so the landing page can hand over the sign-in link.
  - Status text becomes browser-neutral ("Synced with your browser" or "Synced across devices").
- **Docs:**
  - `PRIVACY.md` rewritten: an email address is processed for sign-in, and synced data is stored encrypted in the EU.
  - Store listings get the new disclosures and justifications. This is a store re-review, version 1.1.0.

## Capabilities

### New Capabilities
- `sync-account`: opting in, email-link sign-in, sync passphrase and recovery key, joining a second device, sign out, passphrase change and recovery, reset, and account deletion.
- `cross-device-sync`: encrypted record format, push/pull scheduling, conflict resolution, deletion markers, focus-history merge, offline behaviour, sync status, and coexistence with browser sync.

### Modified Capabilities
- `chrome-extension`: the permission rule now allows optional host permissions for the sync service and `externally_connectable` for the sign-in page. Adds the background sync job and the sign-in handoff.
- `bar-management`: Force Sync and bar deletion respect deletion markers (deleted bars are no longer brought back).
- `store-publication`: PRIVACY.md describes optional encrypted sync, not "nothing is transmitted".

## Impact

- **Code:**
  - `packages/core`: crypto, record codec, sync engine, deletion markers, schema v3
  - `packages/ui`: sync settings, sign-in, passphrase and recovery screens, status
  - `apps/extension`: Firebase adapter, background sync, manifest
  - new `firebase/` folder: Firestore rules, indexes, hosting page, `firebase.json`
- **Dependencies:** `firebase` JS SDK (v11+). It uses `firebase/auth/web-extension` and `firebase/firestore/lite`, and is bundled in the package, so there's no remote code.
- **External services:** a Firebase project owned by the publisher. The free Spark plan is enough to start; usage grows with the number of devices.
- **Store review:** both stores review again because of the new optional permissions and data disclosures.
- **Future:** the Capacitor (mobile) and Tauri (desktop) shells reuse the same sync engine and backend.
