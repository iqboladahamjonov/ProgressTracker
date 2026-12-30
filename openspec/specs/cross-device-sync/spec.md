# cross-device-sync Specification

## Purpose
Defines how optional cross-device sync moves data: end-to-end encrypted records with opaque IDs, which settings sync, the push and pull schedule, newest-wins conflict resolution with day-by-day focus-history merge, deletion markers, offline operation and the sync status shown to the user.
## Requirements
### Requirement: End-to-end encrypted records
Each bar, each Pomodoro bar's focus history and the synced settings SHALL be stored in the backend as separate records encrypted on the device with AES-256-GCM under the account's data key, with a fresh IV per write and `uid|recordId` as additional authenticated data. Record IDs SHALL be an HMAC of the local key, so the backend can't see bar keys, names, notes, values, settings or history. Only ciphertext, the opaque ID, a deleted flag, timestamps and a random device ID SHALL be visible to the backend.

#### Scenario: Backend view
- **WHEN** a record written by the extension is read directly from the database
- **THEN** it contains no plaintext bar name, note, number, date or setting

#### Scenario: Tampered record
- **WHEN** a record's ciphertext or ID is altered or moved on the server
- **THEN** decryption fails, the record is skipped, the local copy is kept and the status reports a sync problem

### Requirement: Synced settings
Theme and notification settings SHALL sync. The toolbar-click choice (side panel or popup) SHALL remain per browser.

#### Scenario: Theme follows the user
- **WHEN** the user switches to dark theme in Chrome
- **THEN** Edge switches to dark theme after its next pull, and Edge's toolbar-click setting is unchanged

### Requirement: Push and pull schedule
Local changes SHALL be queued and pushed in batches about 2 seconds after the last save. The extension SHALL pull on service-worker start, when a view opens, after each push, every minute while any view is open and every 15 minutes otherwise. "Sync now" SHALL push and pull immediately.

#### Scenario: Edit appears on another device
- **WHEN** the user presses +5 on a counter in Chrome while Edge's side panel is open
- **THEN** Edge shows the new value within about a minute without reloading

#### Scenario: Sync now
- **WHEN** the user presses "Sync now"
- **THEN** pending changes are pushed, remote changes are pulled, and the status shows the time of this sync

### Requirement: Conflict resolution
For bar and settings records the version with the newer `updatedAt` SHALL win, ties broken by device ID. Focus history SHALL be stored per device: each device SHALL write its own focus to its own history record for each bar, and a day's total for a bar SHALL be the sum of every device's entry for that day plus any history saved by earlier versions. Records from the same device SHALL be merged day by day keeping the larger values, and history saved by earlier versions SHALL keep being merged day by day by its larger focus total and pomodoro count. A phase that ends by time SHALL be recorded only by the bar's controlling device; a user action SHALL be recorded by the device where it happens. Per-device history SHALL use record and storage names that version 1.1.0 neither reads nor removes.

#### Scenario: Same bar edited on two devices
- **WHEN** a bar is renamed on laptop A at 10:00 and on laptop B at 10:05 while both are offline, and both come back online
- **THEN** both devices end with the 10:05 name

#### Scenario: Focus on two devices the same day
- **WHEN** 50 minutes of focus are logged on laptop A and 30 minutes on laptop B for the same bar and day, neither having synced in between
- **THEN** after syncing, both devices show 80 minutes for that day, and syncing again does not change it

#### Scenario: History from an earlier version
- **WHEN** a bar has 40 minutes today saved by version 1.1.0 and the user then focuses 20 more minutes on a 1.2.0 device
- **THEN** today's total for the bar is 60 minutes

#### Scenario: Both devices advance the same session
- **WHEN** a focus block started on laptop A ends while laptop B also has the running session and advances its copy
- **THEN** the block is counted once, by laptop A

#### Scenario: A 1.1.0 device saves
- **WHEN** a device still on 1.1.0 saves its data to browser sync
- **THEN** the per-device history written by 1.2.0 devices is left in place

### Requirement: Deletion markers
Deleting a bar SHALL record a deletion marker (bar key and time) locally and upload the bar's record as deleted with no content. A deletion marker SHALL win over any version of the bar with an older `updatedAt`. Markers SHALL be kept for 90 days. The bar's focus history SHALL be deleted with it, and restored by Undo.

#### Scenario: Deleted bar stays deleted
- **WHEN** a bar is deleted on laptop A and laptop B, which still has the bar, syncs later
- **THEN** the bar disappears on laptop B and does not reappear on laptop A

#### Scenario: Undo after delete
- **WHEN** a bar is deleted and restored with Undo within 5 seconds
- **THEN** the restore is saved as a newer edit than the deletion, so after the next sync the bar exists on all devices (other devices may briefly show it as deleted)

### Requirement: Offline operation
Local storage SHALL remain the source of truth. Editing SHALL work without a network connection, queued changes SHALL survive browser restarts, and they SHALL be pushed once the connection returns.

#### Scenario: Offline edits
- **WHEN** the user edits bars while offline and restarts the browser
- **THEN** the edits are kept locally, the status shows "Offline — will retry", and they reach other devices after reconnecting

### Requirement: Sync status
The footer and Settings SHALL show one of: "Synced with your browser" (sync off), "Synced across devices · <time>", "Syncing…", "Offline — will retry", "Locked — enter passphrase", or "Sync problem — <reason>".

#### Scenario: Status after success
- **WHEN** a pull completes successfully
- **THEN** the footer shows "Synced across devices" with the time of the last successful sync

