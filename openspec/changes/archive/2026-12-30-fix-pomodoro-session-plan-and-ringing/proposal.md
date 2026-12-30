## Why

Two Pomodoro behaviours surprised users in 1.1.0. Reset (and Start) after the daily goal is met plan only a single focus block, because the planner covers what is left of today's goal rather than the session the user defined, so a "1-hour-focused" bar (30 + 5 + 30) turns into one 30-minute block. And with the same data on more than one browser or laptop, every copy runs its own phase alarms: phases ring twice, and a device that has not yet pulled a Skip still rings for the break that was skipped (a "break over" sound five minutes into the next focus block). A third problem showed up while reviewing Stats: focus history from two devices is merged per day by keeping the larger total, so 30 min on one laptop and 40 min on another the same day show as 40 when neither device had pulled the other first. All three ship in 1.2.0.

## What Changes

- **Session = the full defined plan.** Start, Reset and editing a Pomodoro bar always plan the whole session from `dailyGoalMinutes` (split by `focusMin` with breaks), regardless of focus already credited today. The "goal already met → one extra block" rule is removed. Today's progress, the goal-met message and streaks still use the same goal and keep working as before.
- **Editing mid-session** keeps the current phase and rebuilds the rest so that the session's focus adds up to the goal (focus already done in this session counts; focus from earlier sessions today does not).
- **Editor label** "Daily goal (min)" becomes "Session goal (min)", with a hint that it is also the daily goal.
- **One ringing device.** Each Pomodoro bar records which device last controlled it (Start, Pause, Skip, Reset, ±1 min, edit, keyboard command). Only that device plays the phase sound and shows the phase notification; other devices still advance the state, update the badge and display silently. A bar with no recorded controller (data from 1.1.0) rings everywhere, as before.
- A local, non-synced device id is created per browser profile for this purpose.
- **Focus from several devices adds up.** Each device writes its focus history to its own record (`log:<bar>:<device>`), so devices never overwrite each other; a day's total is the sum over devices. History written by 1.1.0 stays as a read-only legacy part, still merged as before.
- A regression test reproduces the reported single-browser sequence (focus ends → break auto-starts → Skip → focus runs) and asserts no break-end sound.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pomodoro-sessions`: Session planner always covers the full session goal; the goal-met extra-block rule is removed; Reset rebuilds the full plan; the bar records its controlling device.
- `focus-goals`: "Goal edited mid-day" now rebuilds the rest of the session, not today's remainder; the editor label changes to "Session goal".
- `cross-device-sync`: Conflict resolution for focus history adds contributions from different devices instead of keeping the larger total.
- `chrome-extension`: Phase alarms play sounds and show notifications only on the controlling device.

## Impact

- `packages/core/src/pomodoro.ts` (planner callers `startPomodoro`, `resetPomodoro`, `configurePomodoro`; new `controlledBy` stamping), `types.ts` (`PomodoroData.controlledBy?`), `schema.ts` (sanitize the new field).
- `packages/ui/src/App.tsx`, `BarEditor.tsx` (label), `platform.ts` (`deviceId`).
- `apps/extension/src/sw.ts` (`handlePomodoro` ringing check, commands stamp the controller), `main.ts` (device id), local storage key `device:id`.
- `packages/core/src/storage.ts`, `sync.ts`, `apps/extension/src/chromeStorage.ts`: per-device history records.
- Tests in `packages/core/test/pomodoro.test.ts`, `sync.test.ts`; headless check in `.tmp/verify/`.
- No new permissions, no schema version bump (the new field is optional), new per-device history record names in browser sync and cross-device sync.
