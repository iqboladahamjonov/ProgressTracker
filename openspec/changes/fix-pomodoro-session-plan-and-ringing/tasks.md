## 1. Session planner

- [x] 1.1 In `packages/core/src/pomodoro.ts`, make `startPomodoro` (idle/complete), `resetPomodoro` and `configurePomodoro` (idle/complete) plan `plan(cfg.dailyGoalMinutes, cfg)`; remove `remainingGoalMin` and the one-extra-block fallback
- [x] 1.2 Rebuild the mid-session tail in `configurePomodoro` from `goal − completedFocusMs − current focus segment length`
- [x] 1.3 Update `packages/core/test/pomodoro.test.ts`: replace "plan resumes the remaining goal" and "goal already met" tests; add the reported case (60 min at 30/5/15/4, 94 min today → Reset gives F30 S5 F30) and both mid-session edit scenarios

## 2. Controlling device

- [x] 2.1 Add `controlledBy?: string` to `PomodoroData` in `types.ts`; keep it in the `schema.ts` sanitizer when it is a non-empty string ≤ 64 chars
- [x] 2.2 Record the controller in `put()` on user actions (instead of a separate `stampController`) and add `shouldRing(bar, deviceId, now)` (absent, equal, or controller idle more than 24 h by `lastUsedAt`) to `pomodoro.ts`, with tests; check `advance` never changes `controlledBy`
- [x] 2.3 Extension: device id helper (`device:id` in `chrome.storage.local`, `crypto.randomUUID()` on first read); add `deviceId` to `Platform` in `packages/ui/src/platform.ts` and provide it in `main.ts`
- [x] 2.4 `App.tsx`: stamp the controller on every Pomodoro action and when the editor saves a Pomodoro bar
- [x] 2.5 `sw.ts`: stamp the controller in keyboard commands; in `handlePomodoro`, still advance and save, but notify and play sound only when `shouldRing` is true

## 3. Focus history per device

- [x] 3.1 Add `deviceLogs` to `Doc` (`types.ts`, `schema.ts` sanitizer, `emptyDoc`); add `dayEntry(doc, bar, day)` and switch `todayFocusMs`, `barStats`, `allBarsFocus` and the goal-met check to it
- [x] 3.2 Credit focus (`creditFocus`, `countPomodoro`, `stampGoal`) into `deviceLogs[deviceId]`; the core functions take the device id as a parameter
- [x] 3.3 Records `dlog:<barKey>:<dev>` (not `log:`, which 1.1.0 removes) in `chromeStorage.ts` and in `docToRecords` / `applyPull` (`sync.ts`); legacy `log:<barKey>` still read and merged as before; delete and trim apply to all of a bar's records
- [x] 3.4 Tests: 30 min on device A and 40 min on device B the same day, merged in either order and repeatedly, show 70; legacy plus device parts add; deleting a bar removes every record; a 1.1.0 doc loads unchanged

## 4. UI text

- [x] 4.1 `BarEditor.tsx`: label "Session goal (min)" with the hint "Each session plans this much focus. It is also the daily goal."
- [x] 4.2 Help (`Views.tsx`): Reset restores the full session; sounds and notifications play on the device where you last used the Pomodoro

## 5. Verification

- [x] 5.1 Headless Chrome check of the reported single-browser sequence (60/30/5, auto-start breaks on, auto-start focus off): focus ends → break auto-starts → Skip → Start; assert the `pomo:` alarm moves to the focus end and no break-end sound is requested
- [x] 5.2 Headless check of a bar controlled by another device id: it advances with no sound and no notification (one profile, controller set to a foreign id)
- [x] 5.3 `pnpm -r test`, typecheck, lint clean; `openspec validate --strict`
