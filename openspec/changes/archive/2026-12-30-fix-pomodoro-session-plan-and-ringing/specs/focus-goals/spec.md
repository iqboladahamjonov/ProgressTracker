## MODIFIED Requirements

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
