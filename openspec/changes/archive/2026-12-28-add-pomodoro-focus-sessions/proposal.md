## Why

Users want to work toward a longer focus target, for example "2 hours today", without managing every interval by hand. The Pomodoro Technique splits work into 25-minute focus blocks with short breaks and a longer break after every 4 blocks. It's a natural fit for a progress-bar app: one bar can show the whole session plan, and each bar's daily goal shows progress across that day's sessions. Sites such as pomodorotimer.online show users expect a daily focus challenge, streaks and auto-advancing phases. We implement the technique generically, without copying any site's branding, artwork or text.

## What Changes

- New bar type `pomodoro`, each with its own daily focus goal (e.g. 120 min) split into focus blocks and breaks by a planner. It shows as a segmented bar plus a countdown for the current phase.
- Phase controls: Start/Pause, Skip, Reset, ±1 min on the current phase, and Focus n / Short Break / Long Break indicators.
- Settings for each Pomodoro bar: focus, short break and long break lengths, long-break interval, auto-start breaks and auto-start focus, a sound picker (separate sounds for focus end and break end, preview, volume).
- Per-bar daily focus goal with a goal setup dialog ("I want to focus for a total of…"), a streak for each bar, 90-day history for each bar, and a stats view (per bar plus an informational all-bars total).
- Optional links from a Pomodoro bar to any number of counter and timer bars, so completed focus time also advances them.
- Extension additions:
  - an alarm at the end of each phase, with a notification when it switches between focus and break
  - the badge shows the current phase and minutes left
  - the selected alarm sound, played through an offscreen document
  - keyboard shortcuts for start/pause and skip (Alt+Shift+O / Alt+Shift+K; MacCtrl on macOS), avoiding Chrome defaults
- **Permission additions:** `offscreen`, and the `commands` manifest key.

## Capabilities

### New Capabilities
- `pomodoro-sessions`: the session planner, phase state machine, controls, auto-start and sound for the `pomodoro` bar type.
- `focus-goals`: per-bar daily focus goal, day boundaries, per-bar streaks, history, stats and linking to other bars.

### Modified Capabilities
- `chrome-extension`: adds per-phase alarms and notifications, phase-aware badge, offscreen audio, keyboard commands, and the `offscreen` permission. This requires `rebuild-progress-bar-extension` to be archived first.

## Impact

- **Code:**
  - `packages/core`: planner, state machine, daily ledger, migration bump
  - `packages/ui`: segmented bar, countdown, goal dialog, stats view
  - `apps/extension`: service worker phase scheduling, `offscreen.html` audio, manifest commands
- **Storage:** a new `focusLog` (per bar and per day, last 90 days) in the document; sound files are bundled in the extension package. The schema version is bumped, and the migration adds an empty log.
- **Depends on:** `rebuild-progress-bar-extension` (bar model, storage adapter, service worker).
- **Future:** the same planner drives Capacitor local notifications (one per phase end) and a Tauri tray countdown.
