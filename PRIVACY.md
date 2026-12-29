# Privacy Policy — Progress Tracker

_Last updated: 29 December 2026 · Publisher: prod-apps_

This policy applies to the Progress Tracker extension for Google Chrome and Microsoft Edge.

Progress Tracker doesn't sell your data, show ads, or use analytics or tracking. The developer can't read the bars or focus history you sync.

## Without cross-device sync (the default)

**What is stored.** The bars you create (names, notes, numbers, dates, timer state, Pomodoro focus history) and your settings.

**Where it is stored.** Only in your browser, in its built-in extension storage:
- **Sync storage.** Your browser syncs this between your own devices if browser sync is on: Chrome through your Google account, Edge through your Microsoft account.
- **Local storage.** A backup copy on this device.

Browser sync is provided by the browser vendor and governed by its privacy policy: [Google](https://policies.google.com/privacy) for Chrome, [Microsoft](https://privacy.microsoft.com/privacystatement) for Edge. In this mode the extension makes no network requests at all.

## With the optional "Sync across devices"

This is off unless you turn it on in Settings and grant the extension permission to reach the sync service. It uses **Google Firebase** (Authentication and Cloud Firestore), with the database stored in the **European Union** (multi-region `eur3`).

**What is sent and stored:**

| Data | Why | Readable by the developer? |
|---|---|---|
| Your **email address** | To sign you in with an emailed link (Firebase Authentication) | Yes, it's needed to identify your account |
| Your **bars, focus history, theme and notification setting**, each as a separate record | To copy them to your other devices | **No.** They're encrypted on your device with AES-256-GCM before upload |
| Your **data key, encrypted** with your sync passphrase and with your recovery key | So your other devices can unlock your data | **No.** Your passphrase and recovery key never leave your devices |
| For each record: a random ID, the time it was changed, whether it was deleted, and a random device ID | To merge changes correctly | Yes, but they reveal nothing about the content |

**Not sent:** your passphrase, your recovery key, bar names, notes, values, or which records belong to which bar.

**Encryption.** Encryption uses your browser's built-in Web Crypto. The key that protects your data is derived from your sync passphrase with PBKDF2-SHA256 at 600,000 iterations. A separate recovery key can unlock it too. If you lose both, nobody can decrypt the synced copy, including the developer. The data on your devices isn't affected.

**Network access.** When sync is on, the extension connects only to `firestore.googleapis.com`, `identitytoolkit.googleapis.com` and `securetoken.googleapis.com`. The sign-in link opens `progress-tracker-prod-apps.web.app`, a page that only hands the link to the extension and stores nothing.

**Retention and deletion:**
- Synced records stay until you change them, delete them, or delete your account.
- **Settings → Sync across devices → Delete cloud data and account** removes every record, your keys and your sign-in account from the sync service.
- **Sign out** stops syncing on that device and keeps your local data.
- To delete your data, you can also contact us (below).

**Processors.** Google LLC provides Firebase as a data processor ([Firebase privacy and security](https://firebase.google.com/support/privacy)). Firebase Authentication may process your IP address and browser information to protect the sign-in service.

## Everyone

**Notifications and sounds.** Created locally by the browser when a timer, due date or Pomodoro phase ends. You can turn them off in Settings.

**Export.** Settings → Export downloads your data as a JSON file.

**Uninstalling.** Removes all of the extension's data from that browser. Synced data stays in the cloud until you delete it as described above.

**Children.** The extension is not directed at children.

**Your rights.** You can access, export and delete your data at any time using the features above. If you are in the EU, the GDPR gives you these rights, and you can contact us about them.

**Changes.** If this policy changes, the new version is published at this address and with the extension's next update.

**Contact.** Open an issue at https://github.com/iqboladahamjonov/ProgressTracker/issues, or use the support link on the Chrome Web Store or Microsoft Edge Add-ons listing.
