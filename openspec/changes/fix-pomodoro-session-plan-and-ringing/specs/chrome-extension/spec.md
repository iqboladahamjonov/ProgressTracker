## MODIFIED Requirements

### Requirement: Phase alarms and notifications
The service worker SHALL keep one alarm per running Pomodoro bar, set to the current phase's end. On firing it SHALL apply `advance()`, persist the result, and schedule the next alarm on every device. Only on the bar's controlling device (its `controlledBy` equals this device's id, or `controlledBy` is absent) SHALL it show a notification describing the transition (for example "Focus done — 5 min break" or "Break over — Focus 3 of 5") and play the selected sound for that transition (unless "None"). When the plan finishes, the controlling device SHALL announce the total focus and the daily goal status.

#### Scenario: Closed popup transition
- **WHEN** a focus phase ends while every extension view is closed on the controlling device
- **THEN** a notification appears, the badge turns green, and the break starts if auto-start breaks is on

#### Scenario: Two devices, one ring
- **WHEN** the same Pomodoro bar is running in Chrome and in Edge with sync on, the user last pressed Start in Chrome, and a focus phase ends
- **THEN** Chrome plays the focus-end sound and shows the notification, and Edge advances its copy and updates its badge without sound or notification

#### Scenario: Stale copy after Skip
- **WHEN** the user skips a break in Chrome and Edge has not yet pulled that change when the original break end passes
- **THEN** Edge plays no sound and shows no notification for that break end
