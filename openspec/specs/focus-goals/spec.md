# focus-goals Specification

## Purpose
Covers each Pomodoro bar's own daily focus goal and how focus time is credited: local-date day boundaries split at midnight, per-bar streaks, 90-day per-bar history and stats with an informational all-bars total, and crediting focus to any number of linked timer and counter bars.
## Requirements
### Requirement: Per-bar daily focus goal
Each Pomodoro bar SHALL have its own `dailyGoalMinutes`, set with hour and minute steppers ("I want to focus for a total of…"). Only focus time from that bar SHALL count toward its goal; breaks and pauses SHALL NOT count. Each bar SHALL show its own "Today x / goal" progress.

#### Scenario: Bars are independent
- **WHEN** bar "Writing" (goal 2:00) has 50 min of focus today and bar "Reading" (goal 1:00) has 40 min
- **THEN** "Writing" shows 0:50 of 2:00 (42%), "Reading" shows 0:40 of 1:00 (67%), and neither affects the other

#### Scenario: Goal edited mid-day
- **WHEN** a bar's goal changes from 2:00 to 1:30 after 1:00 of focus today
- **THEN** today's progress shows 1:00 of 1:30, and the remaining plan is rebuilt for 30 min

### Requirement: Local day boundaries
Focus SHALL be credited to the bar's entry for the local calendar date on which it occurred. A focus phase spanning local midnight SHALL be split between the two dates. Each date SHALL record the goal that applied on that date.

#### Scenario: Phase across midnight
- **WHEN** a focus phase runs from 23:50 to 00:15
- **THEN** 10 min are credited to the first date and 15 min to the next, both on the same bar

### Requirement: Per-bar streak
Each Pomodoro bar SHALL track its own streak: the number of consecutive days, ending today or yesterday, on which that bar's focus met that day's goal. The current day SHALL NOT break the streak until it has ended.

#### Scenario: Streak increments
- **WHEN** a bar met its goal yesterday (streak 3) and today's focus on it reaches its goal
- **THEN** that bar's streak becomes 4 and a completion message is shown once

#### Scenario: Missed day
- **WHEN** a full day passes without the bar meeting its goal
- **THEN** that bar's streak resets to 0, and other bars' streaks are unaffected

### Requirement: Focus history and stats
The system SHALL keep per-bar, per-day totals (`focusMs`, completed pomodoros, `goalMs`) for the last 90 days. The stats view SHALL show, for each bar: today, this week, current streak, best streak and completed pomodoros. It SHALL also show an informational total of focus time across all bars, which has no goal or streak. History SHALL be included in export/import and removed when its bar is deleted (subject to the delete undo window).

#### Scenario: History trimmed
- **WHEN** a day's entry becomes older than 90 days
- **THEN** it is removed from storage

#### Scenario: Bar deleted
- **WHEN** a Pomodoro bar is deleted and the undo window passes
- **THEN** its history is removed and it no longer appears in the all-bars total

### Requirement: Link to other bars
The system SHALL allow a Pomodoro bar to be linked to any number of counter and timer bars, chosen with checkboxes ("Also add focus time to"). When focus is credited, every linked timer SHALL increase by the same time and every linked counter by 1 per completed focus block. Links to bars that no longer exist SHALL be ignored and dropped on the next save.

#### Scenario: Linked timer
- **WHEN** a Pomodoro bar linked to timer "Dissertation Writing" completes a 25-minute focus block
- **THEN** that timer's `current` increases by 1,500,000 ms

#### Scenario: Several linked bars
- **WHEN** a Pomodoro bar linked to timers "Pomo" and "Thesis" and counter "Pomo count" completes a 25-minute block and is then paused after 10 more minutes of focus
- **THEN** both timers increase by 35 minutes and the counter increases by 1

