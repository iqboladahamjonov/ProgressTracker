# chrome-extension Specification

## Purpose
Specifies the Chrome Manifest V3 packaging of Progress Tracker: side panel (default), popup and full-page views, the minimal permission set and CSP, chrome.storage sync with local fallback, background alarms and notifications, and the toolbar badge.
## Requirements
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
The manifest SHALL request only `storage`, `alarms`, `notifications`, `sidePanel` and `offscreen`, and SHALL declare its keyboard shortcuts with the `commands` manifest key. It SHALL NOT request host permissions, load remote code, use `eval` or include analytics. The default MV3 CSP SHALL apply.

#### Scenario: Manifest audit
- **WHEN** the built manifest is inspected
- **THEN** it has no `host_permissions` and no permissions beyond the five listed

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
The action badge SHALL show the most recently used running Pomodoro bar if there is one; otherwise the first running timer in list order. For Pomodoro, the badge SHALL show minutes left in the current phase: red background during focus, green during breaks, "▶" when waiting. For timers it SHALL show remaining minutes, or "✓" when complete. It SHALL be empty when nothing is running.

#### Scenario: Focus phase badge
- **WHEN** a Pomodoro focus phase has 12 min left
- **THEN** the badge reads "12" on a red background

#### Scenario: Nothing running
- **WHEN** no timers or Pomodoro bars are running
- **THEN** the badge text is empty

### Requirement: Phase alarms and notifications
The service worker SHALL keep one alarm per running Pomodoro bar, set to the current phase's end. On firing it SHALL apply `advance()`, persist the result, show a notification describing the transition (for example "Focus done — 5 min break" or "Break over — Focus 3 of 5"), play the selected sound for that transition (unless "None"), and schedule the next alarm. When the plan finishes, it SHALL announce the total focus and the daily goal status.

#### Scenario: Closed popup transition
- **WHEN** a focus phase ends while every extension view is closed
- **THEN** a notification appears, the badge turns green, and the break starts if auto-start breaks is on

### Requirement: Offscreen audio
Sound SHALL play through an offscreen document created on demand with reason `AUDIO_PLAYBACK` and closed after playback, because service workers can't play audio.

#### Scenario: Single document
- **WHEN** two phase ends happen within a second
- **THEN** only one offscreen document exists at a time and both sounds play

### Requirement: Keyboard commands
The extension SHALL declare `toggle-pomodoro` and `skip-phase` commands acting on the most recently used Pomodoro bar. Suggested keys SHALL avoid Chrome's built-in shortcuts: `Alt+Shift+O` / `Alt+Shift+K` on Windows, Linux and ChromeOS, and `MacCtrl+Shift+O` / `MacCtrl+Shift+K` on macOS (Option combinations type characters on macOS). If Chrome or another extension already uses a suggested key, the command SHALL remain unbound rather than override it, and Settings SHALL link to chrome://extensions/shortcuts for rebinding.

#### Scenario: Key already taken
- **WHEN** another installed extension already uses Alt+Shift+O
- **THEN** `toggle-pomodoro` is left unbound and Settings shows "No shortcut set — assign one"

#### Scenario: Toggle with shortcut
- **WHEN** the user presses the `toggle-pomodoro` shortcut while a focus phase is running
- **THEN** the phase pauses and the badge shows the paused state

