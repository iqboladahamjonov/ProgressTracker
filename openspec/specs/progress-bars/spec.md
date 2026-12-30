# progress-bars Specification

## Purpose
Defines the bar data model and the behaviour of counter, due-date (clock) and timer bars: timestamp-based values, percentile and over-range rules, value label formatting ported from the original progress-timer, and when the display refreshes.
## Requirements
### Requirement: Bar data model
The system SHALL represent every bar with `key` (unique id), `name`, `note` (markdown), `type` (`counter` | `clock` | `timer` | `pomodoro`), `start`, `end`, `current`, `running`, `progress` (`{ start?: epochMs }`), `updatedAt` and an `order` index. Every `timer` bar SHALL have `goal`: `true` for a Goal timer and `false` for a Simple timer. A timer loaded without `goal` (saved by an earlier version) SHALL get `goal: true`.

#### Scenario: New bar has required fields
- **WHEN** a bar of any type is created
- **THEN** it has a unique `key` and numeric `start`, `end` and `current`, and `running` is false unless its type is `clock`

#### Scenario: Older data without the flag
- **WHEN** a timer bar saved by version 1.1.0 (no `goal` field) is loaded
- **THEN** it gets `goal: true` and behaves exactly as before

### Requirement: Percentile and over-range state
The system SHALL compute `percentile = 100 × (current − start) / (end − start)` when `start < end`, and `100 × (start − current) / (start − end)` when `start > end` (count-down). Values outside the range SHALL be clamped to 0–100 and the bar SHALL be flagged `overextend`.

#### Scenario: Value inside range
- **WHEN** a counter has start 0, end 5000 and current 2000
- **THEN** percentile is 40 and overextend is false

#### Scenario: Value beyond end
- **WHEN** a timer has start 0, end 61200000 and current 76543892
- **THEN** percentile is 100, overextend is true, and the bar renders in the over-range style

#### Scenario: Count-down bar
- **WHEN** a counter has start 100, end 0 and current 25
- **THEN** percentile is 75 and overextend is false

### Requirement: Counter bar
A counter bar's `current` SHALL change only through user input: quick-step buttons (default −50, −5, −1, +1, +5, +50, editable per bar) or direct entry.

#### Scenario: Quick step
- **WHEN** the user presses `+5` on a counter with current 2000
- **THEN** current becomes 2005 and the change is persisted

### Requirement: Clock bar
A clock bar SHALL treat `start` and `end` as epoch-ms datetimes and SHALL use the current wall-clock time as `current`, showing progress toward a deadline.

#### Scenario: Halfway to a due date
- **WHEN** a clock bar has start 1 Apr 00:00 and end 30 Apr 00:00, and the time is 15 Apr 12:00
- **THEN** percentile is 50 and the start and end datetimes are labelled under the bar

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

### Requirement: Value label formatting
Labels SHALL be formatted by type:
- counter: the raw number
- clock: localized medium date and short time
- timer: "N day(s)" when days > 0, followed by `H:MM:SS`, following the upstream `msToTimeString` rules (seconds are omitted when days > 0; leading units are dropped below one hour, so 90 s is "1:30" and 5 s is "5")

The value label SHALL sit at the edge of the fill, and the start and end labels SHALL sit below the bar.

#### Scenario: Timer label under an hour
- **WHEN** a timer shows 610000 ms
- **THEN** the label is "10:10"

#### Scenario: Timer label with hours
- **WHEN** a timer shows 3723000 ms
- **THEN** the label is "1:02:03"

#### Scenario: Timer label with days
- **WHEN** a timer shows 2 days and 3 hours 4 minutes
- **THEN** the label is "2 days 3:04"

#### Scenario: Non-numeric input
- **WHEN** a non-number is passed to the time-unit formatter
- **THEN** it throws a TypeError

### Requirement: Display refresh
The UI SHALL refresh time-based bars once per second only while at least one timer or clock bar is running, and SHALL stop refreshing when none are running.

#### Scenario: No time-based bars running
- **WHEN** every timer is paused and no clock bars exist
- **THEN** no periodic refresh is active

