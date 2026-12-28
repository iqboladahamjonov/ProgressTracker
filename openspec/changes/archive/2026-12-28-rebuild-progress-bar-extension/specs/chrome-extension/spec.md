## ADDED Requirements

### Requirement: Manifest V3 package
The extension SHALL be a Manifest V3 package with a side panel view, an action popup and a full-page tab view, all rendering the same bar list. By default, clicking the toolbar icon SHALL open the side panel. A setting "Toolbar click opens: Side panel | Popup" SHALL switch between them and be persisted.

#### Scenario: Load unpacked
- **WHEN** `apps/extension/dist` is loaded through chrome://extensions → Load unpacked
- **THEN** it installs without errors and clicking the toolbar icon opens the side panel

#### Scenario: Switch to popup
- **WHEN** the user sets "Toolbar click opens" to Popup
- **THEN** later toolbar clicks open the popup instead of the side panel, including after a browser restart

#### Scenario: Open full view
- **WHEN** the user picks "Open in tab" from the side panel or popup, or "Open side panel" from the popup
- **THEN** the same bars are shown there and edits appear in every open view

### Requirement: Minimal permissions and CSP
The manifest SHALL request only `storage`, `alarms`, `notifications` and `sidePanel`. It SHALL NOT request host permissions, load remote code, use `eval` or include analytics. The default MV3 CSP SHALL apply.

#### Scenario: Manifest audit
- **WHEN** the built manifest is inspected
- **THEN** it has no `host_permissions` and no permissions beyond the four listed

### Requirement: Sync storage with local fallback
Bars SHALL persist in `chrome.storage.sync`, one item per bar plus a metadata item. When a quota error occurs, data SHALL be written to `chrome.storage.local` and the UI SHALL show that sync is off.

#### Scenario: Cross-view update
- **WHEN** a counter changes in the popup while the tab view is open
- **THEN** the tab view updates through `storage.onChanged` without a reload

#### Scenario: Quota exceeded
- **WHEN** a write to sync storage fails with a quota error
- **THEN** the data is saved locally, nothing is lost, and a "sync off" notice is shown

### Requirement: Completion alerts while closed
The service worker SHALL schedule a `chrome.alarms` alarm at the projected end time of every running timer and every clock bar, and SHALL show a notification when one is reached, if notifications are enabled. Alarms SHALL be rebuilt on install, on browser startup and on every storage change.

#### Scenario: Timer reaches its goal while closed
- **WHEN** a 10-minute timer is started and the popup is closed
- **THEN** a notification "<bar name> reached its goal" appears at about 10 min (within Chrome's alarm accuracy)

#### Scenario: Timer paused
- **WHEN** a running timer is paused
- **THEN** its pending alarm is cleared

### Requirement: Action badge
The action badge SHALL show a short value for the first running timer in list order (remaining minutes, or "✓" when complete), and SHALL be empty when nothing is running.

#### Scenario: Nothing running
- **WHEN** no timers are running
- **THEN** the badge text is empty
