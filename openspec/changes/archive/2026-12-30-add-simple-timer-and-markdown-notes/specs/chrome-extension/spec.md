## MODIFIED Requirements

### Requirement: Completion alerts while closed
The service worker SHALL schedule a `chrome.alarms` alarm at the projected end time of every running Goal timer and every clock bar, and SHALL show a notification when one is reached, if notifications are enabled. Simple timers have no end and SHALL get no alarm. Alarms SHALL be rebuilt on install, on browser startup and on every storage change.

#### Scenario: Timer reaches its goal while closed
- **WHEN** a 10-minute timer is started and the popup is closed
- **THEN** a notification "<bar name> reached its goal" appears at about 10 min (within Chrome's alarm accuracy)

#### Scenario: Timer paused
- **WHEN** a running timer is paused
- **THEN** its pending alarm is cleared

#### Scenario: Simple timer running
- **WHEN** a Simple timer is running
- **THEN** no completion alarm exists for it and no completion notification is ever shown

### Requirement: Action badge
The action badge SHALL show the most recently used running Pomodoro bar if there is one; otherwise the first running timer in list order. For Pomodoro, the badge SHALL show minutes left in the current phase: red background during focus, green during breaks, "▶" when waiting. For Goal timers it SHALL show remaining minutes, or "✓" when complete. For Simple timers it SHALL show elapsed time: minutes below 100 minutes, then hours ("3h"), then days ("2d"). It SHALL be empty when nothing is running.

#### Scenario: Focus phase badge
- **WHEN** a Pomodoro focus phase has 12 min left
- **THEN** the badge reads "12" on a red background

#### Scenario: Nothing running
- **WHEN** no timers or Pomodoro bars are running
- **THEN** the badge text is empty

#### Scenario: Simple timer badge
- **WHEN** the only running bar is a Simple timer at 2 hours 10 minutes elapsed
- **THEN** the badge reads "2h"
