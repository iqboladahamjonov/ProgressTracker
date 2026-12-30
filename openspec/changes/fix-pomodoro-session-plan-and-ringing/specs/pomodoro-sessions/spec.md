## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Controlling device
Each Pomodoro bar SHALL record, in `controlledBy`, the id of the device on which the user last acted on it (Start, Pause, Skip, Reset, ±1 min, saving the editor, or a keyboard command). Advancing through phases by time SHALL NOT change it. The device id SHALL be generated per browser profile, stored locally and never synced. A bar without `controlledBy` SHALL be treated as controlled by every device.

#### Scenario: Action records the device
- **WHEN** the user presses Start on a Pomodoro bar in Chrome on laptop A
- **THEN** the bar's `controlledBy` is laptop A's Chrome device id and that value syncs with the bar

#### Scenario: Data from 1.1.0
- **WHEN** a Pomodoro bar saved by version 1.1.0 (no `controlledBy`) is loaded
- **THEN** it loads without error and every device treats it as its own
