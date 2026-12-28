## 1. Core: planner and state machine

- [x] 1.1 Add the `pomodoro` bar type, config defaults and validation; bump `schemaVersion` with a migration that adds `focusLog` and settings
- [x] 1.2 Implement the pure `plan(remainingMin, cfg)` with tests: 120-minute example, 102-minute merge, goal shorter than a block, long-break interval, resuming with the remaining goal (70 min), goal already met (extra session)
- [x] 1.3 Implement state reducers (start, pause, resume, skip, reset, ±1 min) and `advance(state, now)` with catch-up across many phases
- [x] 1.4 Tests: pauses not counted, skip credits partial focus, restart recovery after 40 min, waiting when auto-start is off
- [x] 1.5 Make the base app filter out unknown bar types instead of crashing

## 2. Core: focus ledger

- [x] 2.1 Implement `focusLog[barKey][date]` crediting by local date, split at midnight, 90-day trim, removal on bar delete
- [x] 2.2 Implement per-bar streak and best-streak, per-bar today/week selectors, and the all-bars total
- [x] 2.3 Linked-bar crediting to any number of linked bars (timer += focus ms; counter += 1 per completed block); migrate the earlier single `linkedBarKey`
- [x] 2.4 Tests: midnight split, streak increment and reset, today not breaking the streak, bars staying independent, goal edited mid-day, export/import round trip including the log

## 3. UI

- [x] 3.1 Segmented Pomodoro track with a position marker, phase label, large countdown, and an ARIA live region
- [x] 3.2 Controls: Start/Pause, Skip, Reset, ±1 min; Pomodoro settings in the bar editor; plan preview with focus and total time
- [x] 3.3 Per-bar goal dialog with hour and minute steppers; "Today x / goal" progress on each Pomodoro bar
- [x] 3.4 Stats view (per bar: today, week, streak, best streak, pomodoros; plus an all-bars total) and the multi-select (checkbox) link-to-bars picker
- [x] 3.5 Sound picker in the bar editor: separate focus-end and break-end sounds, Preview, volume

## 4. Extension integration

- [x] 4.1 Service worker: `pomo:<key>` alarms, run `advance()` when they fire, persist, notify, schedule the next alarm; rebuild on startup
- [x] 4.2 Phase-aware badge (red focus, green break, ▶ waiting)
- [x] 4.3 `offscreen.html` sound playback with on-demand creation and a `hasDocument` guard; copy the 4 files from `sounds/` into the build under slug names (defaults: microwave-timer for focus end, race-start-beeps for break end); write `ASSETS.md` listing each file, its Pixabay author and ID, and the Pixabay Content License (confirmed by the user); credit the authors on the About page
- [x] 4.4 Manifest: add the `offscreen` permission and the `toggle-pomodoro` / `skip-phase` commands (Alt+Shift+O / Alt+Shift+K, MacCtrl+Shift on macOS), checked against Chrome's published shortcut list; Settings link to chrome://extensions/shortcuts; update the permission justifications in `store/listing.md`

## 5. Verification

- [x] 5.1 `pnpm test` passes (planner, state machine, ledger)
- [x] 5.2 Manual run in Chrome with short durations (1/1/2 min): phases advance with the popup closed, notifications and the selected sounds fire, badge colours change, shortcuts work
- [x] 5.3 Close the browser mid-plan, reopen after the phase ends, and confirm catch-up matches the spec
