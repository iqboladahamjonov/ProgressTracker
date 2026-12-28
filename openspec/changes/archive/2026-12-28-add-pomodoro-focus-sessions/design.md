## Context

This change builds on `rebuild-progress-bar-extension`: its timestamp-based bars, the `StorageAdapter`, and the MV3 service worker. Sources for behaviour:
- **Standard Pomodoro rules (Wikipedia):** 25-minute focus, 5–10-minute short break, 20–30-minute long break after 4 pomodoros.
- **pomodorotimer.online:** defaults of 25/5/15 with a long break every 4; a daily focus challenge where focus sessions add up and breaks and pauses don't count; streaks; mini timer.

That site doesn't document how it splits a goal into sessions, so the planner below is our own design.

## Goals / Non-Goals

**Goals:**
- A deterministic, pure planner and a pure state machine in core, fully unit tested.
- Correct timing across popup close, service worker suspension, sleep and restart.
- Only focus time counts toward goals.

**Non-Goals:**
- Background music, scenic or animated backgrounds, uploaded photos, prizes, Discord or community features.
- Task lists with per-task time tracking (possible future change).
- A picture-in-picture mini timer (the side panel and badge cover the need).
- Cloud accounts or leaderboards.

## Decisions

1. **Planner algorithm** (`plan(remainingMin, cfg) → Segment[]`, where `remainingMin` = the bar's `dailyGoalMinutes` − its focus credited today; `goal` below means `remainingMin`):

   ```
   blocks = floor(goal / focus) × focus;  rem = goal mod focus
   if rem ≥ 5      → append rem as a final block
   elif rem > 0    → add rem to the last block (or the only block if goal < focus)
   between block i and i+1: long break if i % longBreakEvery == 0 else short break
   no break after the final block
   ```

   ```
   120 min @ 25/5/15/4
   |F25|s5|F25|s5|F25|s5|F25|  L15  |F20|
   focus 120  ·  breaks 30  ·  wall 150
   ```

   Alternative: equal-length blocks (120 → 5 × 24). Rejected because it departs from the familiar 25-minute unit; we can revisit it as a setting.

2. **State is a cursor plus timestamps**, stored as `{ plan, index, status: idle|running|paused|waiting|complete, phaseStartedAt?, pausedElapsedMs, completedFocusMs }`. Phase elapsed time is `pausedElapsedMs + (now − phaseStartedAt)` while running. `advance(state, now)` is pure and catches up across any number of missed phases. This is what restart recovery relies on: when auto-start is on, phases that ended while the browser was closed are completed in order using their scheduled end times.

3. **Focus is credited when a focus phase ends, is skipped, is reset, or the bar is paused.** It is credited to the day the time occurred on, and split across local midnight if the phase spans it. Break time is never credited. Skipping a focus phase credits only the elapsed part.

4. **Per-bar daily ledger:** `focusLog: { [barKey]: { [YYYY-MM-DD local]: { focusMs, pomodoros, goalMs } } }`, trimmed to 90 days and removed when its bar is deleted. Each bar has its own `dailyGoalMinutes` and its own streak: consecutive days, ending today or yesterday, where `focusMs ≥ goalMs`. A day where the goal hasn't been met yet doesn't break the streak until it has passed. The stats view also shows an all-bars focus total for information only, with no goal or streak. Alternative: one global goal shared by all bars. Rejected by the user in favour of independent goals.

5. **Extension scheduling:** one alarm per running Pomodoro bar, named `pomo:<key>`, set to fire when the current phase ends. On firing, the service worker runs `advance()`, saves the result, notifies, plays the sound, schedules the next alarm, and updates the badge:
   - focus: red with minutes left
   - break: green
   - waiting: "▶"

   Sound plays from `offscreen.html`, using `chrome.offscreen` with reason `AUDIO_PLAYBACK`, because MV3 service workers can't play audio.

6. **Commands:** `toggle-pomodoro` and `skip-phase` act on the most recently used Pomodoro bar. Suggested keys are `Alt+Shift+O` / `Alt+Shift+K`, and `MacCtrl+Shift+O` / `MacCtrl+Shift+K` on macOS, where Option combinations type characters. They're chosen to avoid Chrome's built-in shortcuts. Verified in Chrome 159 (28 Dec 2026): Alt+Shift+P is reserved by the browser and is rejected even in a clean profile, so toggle uses Alt+Shift+O; Alt+Shift+K, O, Y and U are accepted. Chrome leaves a suggested key unassigned if it's already taken, so Settings shows the binding state and links to chrome://extensions/shortcuts.

7. **Sound picker:** the four user-supplied files in `sounds/` plus "None":

   | Label | File | Approx. length | Default |
   |---|---|---|---|
   | Microwave timer | `universfield-microwave-timer-117077.mp3` | 2.2 s | focus end |
   | Race start beeps | `transcendedlifting-race-start-beeps-125125.mp3` | 4.0 s | break end |
   | Alarm clock | `universfield-alarm-clock-ringing-229175.mp3` | 3.4 s | |
   | Heart monitor | `universfield-heart-monitor-beep-153306.mp3` | 8.0 s | |

   The defaults are the two shortest, distinct sounds: a "time's up" ding to end focus and a "get going" countdown to end a break. Lengths are estimated from file size and bitrate. The build copies `sounds/` into the extension under short slug names (e.g. `sounds/microwave-timer.mp3`). The user confirmed (2026-12-28) that all four files come from Pixabay and are covered by the Pixabay Content License: use inside an app is allowed, attribution isn't required, and the files must not be redistributed as standalone audio. Credits to the authors universfield and transcendedlifting are added voluntarily in `ASSETS.md` and the About page. There are separate selections for focus end and break end, a Preview button and a per-bar volume. Preview plays through the same offscreen path. No user-uploaded or remote audio, which keeps the package self-contained for store review.

## Risks / Trade-offs

- [Chrome alarms fire late (up to ~1 min when idle)] → Values come from timestamps; the notification text uses the actual end time; `advance()` catches up.
- [Two devices running the same bar through sync conflict] → The bar records the device that started it; Force Sync merges using the newer `updatedAt`. Documented as a limitation.
- [Offscreen documents limit] → Create the document on demand, close it after playback, and guard with `chrome.offscreen.hasDocument`.
- [Pixabay licence forbids redistributing sounds as standalone files] → Ship them only inside the extension package; never offer them as downloads or in a separate sound pack.
- [Gamification creep, such as prizes] → Explicitly a non-goal; only streaks and stats are in scope.

## Migration Plan

- Bump `schemaVersion` and add an empty `focusLog` and default Pomodoro settings. Existing bars are unaffected.
- Rollback: older builds ignore bars with an unknown `type`, so they must be filtered out rather than crash. Add this guard to the base app in the same release.

## Resolved Decisions (answered by the user, 2026-12-28)

- **Daily goal:** each Pomodoro bar has its own daily goal and streak (Decision 4).
- **Shortcuts:** suggested keys avoid Chrome defaults; a key that's already taken stays unbound and the user can rebind it (Decision 6).
- **Sound:** a sound picker using the user's four files in `sounds/`; defaults are Microwave timer (focus end) and Race start beeps (break end) (Decision 7).

## Open Questions

None outstanding.
