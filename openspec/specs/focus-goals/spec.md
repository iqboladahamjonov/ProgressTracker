# focus-goals Specification

## Purpose
Covers each Pomodoro bar's own daily focus goal and how focus time is credited: local-date day boundaries split at midnight, per-bar streaks, 90-day per-bar history and stats with an informational all-bars total, and crediting focus to any number of linked timer and counter bars.
## Requirements
### Requirement: Per-bar daily focus goal
Each Pomodoro bar SHALL have its own `dailyGoalMinutes`, labelled "Session goal (min)" in the editor with a hint that it is also the daily goal. Each session SHALL plan this much focus, and the same value SHALL be the bar's daily goal. Only focus time from that bar SHALL count toward its goal; breaks and pauses SHALL NOT count. Each bar SHALL show its own "Today x / goal" progress.

#### Scenario: Bars are independent
- **WHEN** bar "Writing" (goal 2:00) has 50 min of focus today and bar "Reading" (goal 1:00) has 40 min
- **THEN** "Writing" shows 0:50 of 2:00 (42%), "Reading" shows 0:40 of 1:00 (67%), and neither affects the other

#### Scenario: Goal edited mid-session
- **WHEN** a session with a 2:00 goal has completed 1:00 of focus in this session and the user changes the goal to 1:30 during a break
- **THEN** today's progress shows 1:00 of 1:30, the current break is kept, and the rest of the session is rebuilt for 30 min of focus

#### Scenario: Goal edited mid-session after earlier sessions
- **WHEN** today already has 1:00 of focus from an earlier session, the current session (goal 1:00) has completed 0:30, and the user changes the goal to 1:30 during a break
- **THEN** the rest of the session is rebuilt for 1:00 of focus (1:30 minus the 0:30 done in this session), and today's progress shows 1:30 of 1:30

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
The system SHALL keep per-bar, per-day totals (`focusMs`, completed pomodoros, `goalMs`) for the last 90 days. The stats view SHALL be a table with one row per active Pomodoro bar and the columns Bar, Today (✔ when that day's goal is met), 7 d, 30 d, Streak, Best, and 🍅 today / 30 d. Each row SHALL be collapsed by default and expandable to details: goal met on N of the last 30 days, daily average over 30 days, the goal, 🍅 today and over 30 days, and a 30-day bar chart marking goal-met days, with a text alternative. An "Archived (n)" row, collapsed by default and shown only when archived Pomodoro bars exist, SHALL list them with the same columns and details plus Restore and Delete permanently. The footer SHALL show Today, 7 d and 30 d totals for "All bars (active)" and "All bars (active + archived)", or a single "All bars" row when nothing is archived; these totals are informational, with no goal or streak. A hint SHALL state that Stats count Pomodoro focus only, that timers linked to a Pomodoro receive its focus time, and that history is kept for 90 days. History SHALL be included in export/import, kept when its bar is archived, and removed when its bar is deleted (subject to the delete undo window).

#### Scenario: History trimmed
- **WHEN** a day's entry becomes older than 90 days
- **THEN** it is removed from storage

#### Scenario: Bar deleted
- **WHEN** a Pomodoro bar is deleted and the undo window passes
- **THEN** its history is removed and it no longer appears in any total

#### Scenario: Bar archived
- **WHEN** a Pomodoro bar with 4:20 of focus in the last 30 days is archived
- **THEN** it moves under "Archived (1)", "All bars (active)" no longer includes its 4:20, and "All bars (active + archived)" still does

#### Scenario: Row details
- **WHEN** the user expands the row of a bar that met its goal on 18 of the last 30 days with 21:45 of focus in that period
- **THEN** the details show "Goal met 18/30 days", "avg 0:43", and a 30-bar chart with 18 days marked as met

#### Scenario: Only timers
- **WHEN** the user has timers but no Pomodoro bar and opens Stats
- **THEN** the page explains that Stats count Pomodoro focus only and that a Pomodoro bar is needed

#### Scenario: Narrow panel
- **WHEN** Stats is shown in a side panel narrower than 400 px
- **THEN** the Best column is hidden and remains visible in each row's details

### Requirement: Link to other bars
The system SHALL allow a Pomodoro bar to be linked to any number of counter and timer bars, chosen with checkboxes ("Also add focus time to"). When focus is credited, every linked timer SHALL increase by the same time and every linked counter by 1 per completed focus block. Archived bars SHALL NOT be offered as link targets and SHALL NOT be credited while archived; their existing links SHALL be kept and work again after restore. Links to bars that no longer exist SHALL be ignored and dropped on the next save.

#### Scenario: Linked timer
- **WHEN** a Pomodoro bar linked to timer "Dissertation Writing" completes a 25-minute focus block
- **THEN** that timer's `current` increases by 1,500,000 ms

#### Scenario: Several linked bars
- **WHEN** a Pomodoro bar linked to timers "Pomo" and "Thesis" and counter "Pomo count" completes a 25-minute block and is then paused after 10 more minutes of focus
- **THEN** both timers increase by 35 minutes and the counter increases by 1

#### Scenario: Archived link target
- **WHEN** timer "Thesis" is archived and a Pomodoro bar linked to it completes a 25-minute block
- **THEN** "Thesis" does not change, and after it is restored the next block credits it again

