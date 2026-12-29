## 1. Backend setup (publisher, with step-by-step guide)

- [x] 1.1 Write `firebase/SETUP.md`: create the Firebase project (Spark plan), create Firestore in `eur3`, enable Email link sign-in, restrict the API key to the Identity Toolkit, Token Service and Firestore APIs, check authorized domains, install the Firebase CLI, deploy
- [x] 1.2 `firebase/firestore.rules`: per-user access, field and size validation, `serverAt == request.time`; `firestore.indexes.json` for the `serverAt` query
- [ ] 1.3 (written in `firebase/test/rules.test.mjs`; not run: this machine has no Java for the emulator) Rules tests with the Firestore emulator (own user allowed, other user denied, oversized or invalid documents denied)
- [x] 1.4 `firebase/hosting/auth/finish.html` + `finish.js`: hand the link to the extension (Chrome ID, Edge ID, dev ID), with a "Copy sign-in link" fallback; `firebase.json`
- [x] 1.5 Publisher creates the project and deploys (deployed 29 Dec 2026: rules active, landing page live at https://progress-tracker-prod-apps.web.app)

## 2. Core: data model and crypto

- [x] 2.1 Schema v3: `tombstones`, a migration from v2, and `mergeDocs`, Import → Merge and Force Sync respecting markers (fixes deleted bars coming back), with tests
- [x] 2.2 Delete and Undo write and remove markers; 90-day trim; tests
- [x] 2.3 `core/crypto`: data key generation, PBKDF2 wrap/unwrap, recovery key format and HKDF wrap, key check, AES-GCM with additional authenticated data, HMAC record IDs; tests (round trip, wrong passphrase, tampering, recovery)
- [x] 2.4 Record codec: Doc ⇄ records (bar, log, settings, deleted), change detection against pushed hashes; tests
- [x] 2.5 Sync engine (pure): plan the push, apply the pull (newest wins, day-by-day log merge, markers win), cursor handling; tests for every conflict scenario in the spec

## 3. Extension: Firebase adapter and background sync

- [x] 3.1 Add the `firebase` SDK (`auth/web-extension`, `firestore/lite`); check the bundle size and that no remote code is loaded
- [x] 3.2 `SyncBackend` interface in core plus a Firebase implementation (keys document, record batch writes, paged pull, account deletion)
- [x] 3.3 Service-worker sync session: queue in `storage.local`, debounced push, pull schedule and alarms, lock state, `storage.session` key cache, status broadcast
- [x] 3.4 Message API for views (start sign-in, complete with link, set passphrase, unlock, recovery, change passphrase, sync now, sign out, reset, delete account)
- [x] 3.5 `onMessageExternal` handoff with an origin check; manifest: `optional_host_permissions`, `externally_connectable`; permission request on "Turn on"
- [x] 3.6 Browser-neutral status texts; "Sync now" replaces Force Sync when sync is on

## 4. UI

- [x] 4.1 Settings → "Sync across devices": off state and the turn-on flow (permission, email, "check your inbox", paste link)
- [x] 4.2 First device: passphrase with strength hint, recovery key screen with "I saved it", copy and download; joining: passphrase or recovery key
- [x] 4.3 Sync on: status, Sync now, Stay unlocked, Change passphrase, Sign out, Reset sync, Delete cloud data and account (with confirmations)
- [x] 4.4 Footer status variants; Help page section on sync and keys

## 5. Docs and stores

- [x] 5.1 Rewrite PRIVACY.md (what's sent, where it's stored (EU, Firebase), encryption, deletion); update README (features, how sync works)
- [x] 5.2 `store/listing.md`: optional host-permission justifications, Chrome privacy-practices and Edge data disclosures, updated description; version 1.1.0
- [x] 5.3 Update TODO.local.md with the Firebase plan and usage notes

## 6. Verification

- [x] 6.1 `pnpm test`, typecheck, lint, build, zip; manifest audit (no required host permissions)
- [x] 6.2 (passed 29 Dec 2026, publisher; sign-in emails arrived in spam, so a hint was added to the sign-in step) Live check against the deployed project with two browser profiles (Chrome + Edge): sign-in through the handoff and by pasting, first-device setup, joining, an edit propagating both ways, delete propagating, offline queue, wrong passphrase, recovery key, sign out, account deletion
- [x] 6.3 Check the Firestore data in the console: only ciphertext, opaque IDs and timestamps
