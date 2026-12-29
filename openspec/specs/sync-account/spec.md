# sync-account Specification

## Purpose
Covers the user-facing sync account: opting in, email-link sign-in through the landing page, the sync passphrase and recovery key, joining another device, staying unlocked, passphrase change and recovery, reset, sign out and deleting the cloud data and account.
## Requirements
### Requirement: Opt-in sync
Cross-device sync SHALL be off by default. Settings SHALL offer "Sync across devices" with a short explanation of what is uploaded (encrypted data, the account email, timestamps). Turning it on SHALL first request the sync host permissions; if the user declines, sync SHALL stay off and nothing SHALL be sent.

#### Scenario: Never enabled
- **WHEN** a user installs the extension and never turns sync on
- **THEN** the extension makes no network requests and requests no host permissions

#### Scenario: Permission declined
- **WHEN** the user clicks "Turn on" and declines the browser's permission prompt
- **THEN** sync stays off and Settings explains that the permission is required

### Requirement: Email-link sign-in
The user SHALL sign in by entering an email address and opening the sign-in link sent to it. The link's landing page SHALL hand the link to the extension automatically when it is open in the same browser, and SHALL otherwise offer "Copy sign-in link" so the user can paste it into the extension. The extension SHALL accept only valid sign-in links for its own Firebase project.

#### Scenario: Same browser
- **WHEN** the user requests a link in Chrome and clicks it in Chrome
- **THEN** the landing page passes the link to the extension, the extension is signed in, and the landing page says it can be closed

#### Scenario: Different browser or device
- **WHEN** the user requests a link in Edge but opens the email on a phone
- **THEN** the landing page shows "Copy sign-in link", and pasting it into the Edge extension completes sign-in after confirming the email address

#### Scenario: Invalid link
- **WHEN** a pasted text is not a valid sign-in link for the project or has expired
- **THEN** sign-in fails with a clear message and no account state changes

### Requirement: Sync passphrase and recovery key on the first device
When an account has no keys yet, the extension SHALL ask the user to choose a sync passphrase (at least 10 characters) and SHALL then show a recovery key once. The user SHALL confirm "I saved my recovery key" before any data is uploaded. The data key SHALL be stored on the server only wrapped by the passphrase-derived key and by the recovery key.

#### Scenario: First upload after confirmation
- **WHEN** the user sets a passphrase and confirms the recovery key is saved
- **THEN** all local bars, histories and synced settings are encrypted and uploaded, and the status shows "Synced"

#### Scenario: Recovery key not confirmed
- **WHEN** the user closes the recovery-key screen without confirming
- **THEN** nothing is uploaded and the next attempt shows the same recovery key again until confirmed

### Requirement: Joining another device
When an account already has keys, the extension SHALL ask for the sync passphrase, or the recovery key instead, to unlock the data key. It SHALL then download and merge the cloud data with the device's local data. Local data SHALL never be discarded during joining.

#### Scenario: Chrome and Edge share data
- **WHEN** bars exist in Chrome (already syncing) and the user signs in with the same email in Edge and enters the passphrase
- **THEN** Edge shows the union of its local bars and the Chrome bars, and Chrome shows Edge's local bars after its next pull

#### Scenario: Wrong passphrase
- **WHEN** the user enters a wrong passphrase
- **THEN** unlocking fails with "Wrong passphrase", no data is downloaded or uploaded, and the user can retry or use the recovery key

### Requirement: Staying unlocked
After unlocking, the device SHALL keep the data key so sync continues in the background. With "Stay unlocked on this device" (default on) it SHALL survive browser restarts; with it off, the passphrase SHALL be asked again after a browser restart, and sync SHALL pause with status "Locked" until then.

#### Scenario: Locked after restart
- **WHEN** "Stay unlocked" is off and the browser restarts
- **THEN** the status shows "Locked — enter passphrase", local editing still works, and changes are pushed after unlocking

### Requirement: Passphrase change and recovery
The user SHALL be able to change the passphrase (re-wrapping only the data key) and, if the passphrase is forgotten, unlock with the recovery key and set a new passphrase. Existing encrypted records SHALL remain readable without re-upload.

#### Scenario: Forgotten passphrase
- **WHEN** the user chooses "Use recovery key", enters it correctly and sets a new passphrase
- **THEN** the device unlocks, other devices keep working until they next need the passphrase, and the new passphrase works everywhere

### Requirement: Reset sync
If both the passphrase and the recovery key are lost, the user SHALL be able to "Reset sync". This SHALL delete all cloud records and keys for the account after an explicit confirmation, then set up new keys and upload from the current device. Local data SHALL be kept.

#### Scenario: Reset
- **WHEN** the user confirms "Reset sync" on a device
- **THEN** the old cloud data is deleted, a new passphrase and recovery key are set, the current device's data is uploaded, and other devices show "Locked — enter the new passphrase"

### Requirement: Sign out and account deletion
"Sign out" SHALL stop syncing on this device, forget its keys and cursor, remove the optional host permissions, and keep all local data. "Delete cloud data and account" SHALL, after confirmation, delete every record, the keys document and the authentication account, then sign out.

#### Scenario: Sign out keeps local data
- **WHEN** the user signs out
- **THEN** all bars remain on the device, browser-only sync continues, and no further requests go to the sync service

#### Scenario: Delete account
- **WHEN** the user confirms account deletion
- **THEN** no records or keys remain for that user in the backend and the email can be used to create a fresh account

