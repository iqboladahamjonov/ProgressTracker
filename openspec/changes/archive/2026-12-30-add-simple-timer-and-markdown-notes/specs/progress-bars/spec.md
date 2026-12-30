## MODIFIED Requirements

### Requirement: Bar data model
The system SHALL represent every bar with `key` (unique id), `name`, `note` (markdown), `type` (`counter` | `clock` | `timer` | `pomodoro`), `start`, `end`, `current`, `running`, `progress` (`{ start?: epochMs }`), `updatedAt` and an `order` index. Every `timer` bar SHALL have `goal`: `true` for a Goal timer and `false` for a Simple timer. A timer loaded without `goal` (saved by an earlier version) SHALL get `goal: true`.

#### Scenario: New bar has required fields
- **WHEN** a bar of any type is created
- **THEN** it has a unique `key` and numeric `start`, `end` and `current`, and `running` is false unless its type is `clock`

#### Scenario: Older data without the flag
- **WHEN** a timer bar saved by version 1.1.0 (no `goal` field) is loaded
- **THEN** it gets `goal: true` and behaves exactly as before

### Requirement: Timer bar computed from timestamps
A timer bar SHALL accumulate elapsed milliseconds. While running it SHALL store `progress.start` and its value SHALL be `current + (now − progress.start)`; it MUST NOT depend on a counting tick. A Goal timer SHALL show progress toward its goal (`end`). A Simple timer SHALL count up with no target: it SHALL show the elapsed time in large type with Start/Pause and Reset, and no track, percentage or start/end labels. It SHALL never be complete or over-range. Switching a timer between Goal and Simple mode SHALL keep its elapsed time and running state; a Simple timer SHALL keep its last goal so that switching back pre-fills it.

#### Scenario: Start and pause
- **WHEN** the user starts a timer at current 0 and pauses it 90 s later
- **THEN** current is 90000, `running` is false and `progress` is empty

#### Scenario: Survives closing the view
- **WHEN** a timer runs, the UI is closed for 10 min, then reopened
- **THEN** the displayed elapsed time includes those 10 min

#### Scenario: Start while already started
- **WHEN** start is requested while `progress.start` is already set
- **THEN** the system banks the elapsed time first, then restarts without losing time

#### Scenario: Reset
- **WHEN** the user presses Reset on a timer
- **THEN** current becomes 0 and the running state is unchanged

#### Scenario: Simple timer display
- **WHEN** a Simple timer has run for 1 hour 34 minutes 15 seconds
- **THEN** its card shows "1:34:15" in large type and no progress track

#### Scenario: Goal timer to Simple timer
- **WHEN** a running Goal timer with a 4-hour goal and 1 hour elapsed is switched to Simple timer
- **THEN** it keeps running, shows 1:00:00 counting up with no target, and no goal-reached alert is scheduled

#### Scenario: Simple timer back to Goal timer
- **WHEN** that Simple timer is switched back to Goal timer, the editor pre-fills 4 hours, and the user changes the goal to 5 hours
- **THEN** the bar shows 1 hour of 5 hours elapsed (20%) and keeps running
