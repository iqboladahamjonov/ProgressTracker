## MODIFIED Requirements

### Requirement: Minimal permissions and CSP
The manifest SHALL request only `storage`, `alarms`, `notifications`, `sidePanel` and `offscreen`, and SHALL declare its keyboard shortcuts with the `commands` manifest key. It SHALL NOT request host permissions, load remote code, use `eval` or include analytics. The default MV3 CSP SHALL apply.

#### Scenario: Manifest audit
- **WHEN** the built manifest is inspected
- **THEN** it has no `host_permissions` and no permissions beyond the five listed

### Requirement: Action badge
The action badge SHALL show the most recently used running Pomodoro bar if there is one; otherwise the first running timer in list order. For Pomodoro, the badge SHALL show minutes left in the current phase: red background during focus, green during breaks, "▶" when waiting. For timers it SHALL show remaining minutes, or "✓" when complete. It SHALL be empty when nothing is running.

#### Scenario: Focus phase badge
- **WHEN** a Pomodoro focus phase has 12 min left
- **THEN** the badge reads "12" on a red background

#### Scenario: Nothing running
- **WHEN** no timers or Pomodoro bars are running
- **THEN** the badge text is empty

## ADDED Requirements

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
