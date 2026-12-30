# pomodoro-sessions Specification

## Purpose
Defines the Pomodoro bar type: its configuration, the planner that splits the remaining daily goal into focus blocks and breaks, the timestamp-based phase state machine with catch-up, the phase controls (start/pause, skip, reset, ±1 min), the segmented visualization, and the sound picker.
## Requirements
### Requirement: Pomodoro bar configuration
A `pomodoro` bar SHALL have `dailyGoalMinutes` (its own daily focus goal), `focusMin` (default 25), `shortBreakMin` (default 5), `longBreakMin` (default 15), `longBreakEvery` (default 4), `autoStartBreaks` (default true), `autoStartFocus` (default false), `focusEndSound`, `breakEndSound`, `volume`, and `linkedBarKeys` (a list of counter/timer bar keys; empty by default).

#### Scenario: Defaults
- **WHEN** the user creates a Pomodoro bar with a 2-hour goal and no other settings
- **THEN** it uses 25/5/15 minutes with a long break every 4 focus blocks

#### Scenario: Invalid configuration
- **WHEN** the user enters a goal of 0 or a focus length under 1 minute
- **THEN** saving is blocked and the invalid field is identified

### Requirement: Session planner
The system SHALL build every new session plan (Start from idle or complete, Reset, and editing an idle or complete bar) from the bar's full session goal, `dailyGoalMinutes`, regardless of focus already credited today. It SHALL split the goal into focus blocks of `focusMin`. A remainder of 5 minutes or more SHALL become a final block, and a smaller remainder SHALL be added to the last block. A short break SHALL follow each block except every `longBreakEvery`-th block, which SHALL be followed by a long break. No break SHALL follow the final block. Before starting, the UI SHALL show total focus time and total time including breaks.

#### Scenario: Two-hour goal
- **WHEN** the goal is 120 min at 25/5/15/4
- **THEN** the plan is F25 S5 F25 S5 F25 S5 F25 L15 F20, focus totals 120 min and the total including breaks is 150 min

#### Scenario: Small remainder merged
- **WHEN** the goal is 102 min at 25/5/15/4
- **THEN** the plan is F25 S5 F25 S5 F25 S5 F27 with no trailing break

#### Scenario: Earlier focus today does not shorten the session
- **WHEN** a bar with a 120-minute goal already has 50 min of focus today and the user starts a new session
- **THEN** the plan covers the full 120 min: F25 S5 F25 S5 F25 S5 F25 L15 F20

#### Scenario: Goal already met
- **WHEN** a bar with a 60-minute goal at 30/5/15/4 already has 94 min of focus today and the user presses Reset, then Start
- **THEN** after Reset the bar shows the plan F30 S5 F30 ("Focus 1 of 2", 1:00 focus, 1:05 total), and Start runs that plan

#### Scenario: Goal shorter than one block
- **WHEN** the goal is 20 min with a 25-minute focus length
- **THEN** the plan is a single F20

### Requirement: Phase state from timestamps
Pomodoro state SHALL be a cursor over the plan (`index`, `status`, `phaseStartedAt`, `pausedElapsedMs`, `completedFocusMs`). Elapsed and remaining time SHALL be computed from timestamps, and a pure `advance(state, now)` SHALL catch up over any number of phases that ended while the app was closed.

#### Scenario: Restart recovery
- **WHEN** a running plan with auto-start on is left closed for 40 min starting at the beginning of F25
- **THEN** on reopening, F25 and S5 are complete, the second F25 has 10 min elapsed, and completed focus is 25 min plus the 10 min in progress

#### Scenario: Waiting without auto-start
- **WHEN** a break ends and `autoStartFocus` is false
- **THEN** status becomes `waiting` and the next focus phase starts only when the user presses Start

### Requirement: Phase controls
The bar SHALL provide Start/Pause, Skip (end the current phase now), Reset (discard the current plan and rebuild the full session plan, keeping already credited focus), and +1 / −1 minute on the current phase (never below the time already elapsed).

#### Scenario: Pause does not count
- **WHEN** a focus phase is paused for 10 minutes and then resumed
- **THEN** those 10 minutes are not credited to focus time

#### Scenario: Skip focus
- **WHEN** the user skips a focus phase after 12 minutes
- **THEN** 12 minutes are credited and the next break begins (or waits, depending on auto-start)

#### Scenario: Skip break
- **WHEN** a break is running, the user presses Skip and then starts the next focus block
- **THEN** the break's pending alarm is replaced by the focus block's end, and no break-end sound or notification occurs at the original break end

#### Scenario: Reset keeps credited focus
- **WHEN** the user resets a session after 40 min of focus
- **THEN** those 40 min stay in today's total and the bar shows the full session plan, idle

#### Scenario: Extend phase
- **WHEN** the user presses +1 min during a 5-minute break
- **THEN** that break becomes 6 minutes and the total including breaks increases by 1 minute

### Requirement: Pomodoro visualization
The bar SHALL show a segmented track: focus segments solid, short breaks lighter, long breaks visually distinct. It SHALL also show a marker at the current position, the current phase label ("Focus 3 of 5", "Short Break" or "Long Break") and a large countdown. Phase changes SHALL be announced through an ARIA live region.

#### Scenario: Current position
- **WHEN** the second focus block is 50% through
- **THEN** the marker sits halfway across the third segment and the label reads "Focus 2 of 5"

### Requirement: Sound picker
Each Pomodoro bar SHALL let the user choose, separately for focus end and break end, one sound from the bundled set ("Microwave timer", "Race start beeps", "Alarm clock", "Heart monitor", or "None"), with a Preview button and a volume slider. The defaults SHALL be "Microwave timer" for focus end and "Race start beeps" for break end. The sound files SHALL come from the repository's `sounds/` folder, be copied into the extension package at build time, and never be fetched remotely.

#### Scenario: Default sounds
- **WHEN** a new Pomodoro bar is created and its sounds are not changed
- **THEN** "Microwave timer" plays when a focus phase ends and "Race start beeps" when a break ends

#### Scenario: Different sounds per transition
- **WHEN** focus end is set to "Alarm clock" and break end to "Heart monitor"
- **THEN** "Alarm clock" plays when a focus phase ends and "Heart monitor" when a break ends

#### Scenario: Preview
- **WHEN** the user presses Preview next to a sound
- **THEN** that sound plays once at the selected volume without changing timer state

#### Scenario: None selected
- **WHEN** the selected sound is "None" and a phase ends
- **THEN** no audio plays but the visual and notification changes still happen

### Requirement: Controlling device
Each Pomodoro bar SHALL record, in `controlledBy`, the id of the device on which the user last acted on it (Start, Pause, Skip, Reset, ±1 min, saving the editor, or a keyboard command). Advancing through phases by time SHALL NOT change it. The device id SHALL be generated per browser profile, stored locally and never synced. A bar without `controlledBy` SHALL be treated as controlled by every device.

#### Scenario: Action records the device
- **WHEN** the user presses Start on a Pomodoro bar in Chrome on laptop A
- **THEN** the bar's `controlledBy` is laptop A's Chrome device id and that value syncs with the bar

#### Scenario: Data from 1.1.0
- **WHEN** a Pomodoro bar saved by version 1.1.0 (no `controlledBy`) is loaded
- **THEN** it loads without error and every device treats it as its own

