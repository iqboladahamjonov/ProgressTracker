## Context

`plan()` itself is correct. The problem is what callers pass to it: `startPomodoro`, `resetPomodoro` and `configurePomodoro` call `plan(remainingGoalMin(...))`, where the remaining goal is `dailyGoalMinutes − focus credited today`. Once the goal is met that is ≤ 0, so Reset produces an empty plan and Start falls back to `plan(cfg.focusMin)`, a single block. `newPomodoroData` plans the full goal, so a new bar and a reset bar look different.

Ringing: `sw.ts` keeps a `pomo:<key>` alarm per running bar and, when it fires, `handlePomodoro` advances the stored doc and plays the sound for the last `phase-end` transition. A single browser handles Skip correctly: the save triggers `refresh()` → `rebuildAlarms()`, the alarm moves to the new phase end, and a stale alarm finds no transition. But every browser profile holding the same data (Chrome `storage.sync` on another laptop, or another browser via cross-device sync, which pulls every 15 minutes when no view is open) has its own alarm. Until it pulls the Skip, its copy still says "break running", so its alarm fires at the old break end and it rings.

## Goals / Non-Goals

**Goals:**
- Start / Reset / edit always produce the session the user defined.
- Exactly one device rings and notifies per phase change, which is the device the user is using.
- No migration or schema bump; mixed 1.1.0 / 1.2.0 devices keep working.

**Non-Goals:**
- Real-time propagation of Pomodoro state between devices (Firestore Lite has no listeners; still pull-based).
- Pulling before ringing (rejected below).
- Changing streak or goal-met rules.

## Decisions

### 1. The session plan ignores focus already credited today

`startPomodoro` (from idle/complete), `resetPomodoro` and `configurePomodoro` (idle/complete) call `plan(cfg.dailyGoalMinutes, cfg)`. `remainingGoalMin` is removed. Today's progress, goal-met transition and streaks are unchanged: they read the focus log, not the plan.

Mid-session edit (`configurePomodoro` while running/paused/waiting): keep segments up to and including the current one, then append `plan(remMin, cfg, priorBlocks, leadingBreak)`, where

```
remMin = goal − st.completedFocusMs − (current segment is focus ? current segment length : 0)
```

So the session's planned focus totals the goal, counting only this session. *Alternative considered:* keep the today-remaining planner but plan a full session once the goal is met (option B in explore). Rejected by the user: a session should be predictable and match its definition.

The field stays `dailyGoalMinutes` (no data change). The editor label becomes "Session goal (min)" with the hint "Each session plans this much focus. It is also the daily goal."

### 2. `controlledBy` decides who rings

- `PomodoroData.controlledBy?: string`: the device id of the last device where the user acted on the bar.
- Recorded on every user action (start, pause, toggle, skip, reset, adjust, configure, keyboard command): the core functions take an optional trailing `dev` argument and the internal `put()` stamps `controlledBy` whenever it saves a user action. `advance` (alarm/catch-up) never changes it. *(Implementation note: this replaces the separate `stampController` helper planned earlier.)*
- `handlePomodoro` still advances and saves on every device (keeps badge and state consistent), but plays the sound and creates the notification only if `controlledBy` is absent or equals this device's id.
- Device id: 12 hex characters taken from `crypto.randomUUID()`, stored in `chrome.storage.local` under `device:id`, created on first read (the same short id is used for history record names). It is not synced; each browser profile gets its own. Exposed to views via `Platform.deviceId`.
- Sync: `controlledBy` rides inside the bar payload, and the bar's `updatedAt` changes on user actions, so newest-wins carries the latest controller to other devices.

*Alternative considered:* run a sync pull before ringing. Rejected: only helps cross-device sync (not `storage.sync` across laptops), adds network latency to the alarm, and still double-rings when both copies are current.

### 3. Compatibility

- 1.1.0 devices ignore `controlledBy` and keep ringing. The sanitizer in 1.1.0 drops unknown pomodoro fields, so if a 1.1.0 device writes the bar, the field is lost until the next action on a 1.2.0 device. Accepted: the fallback is the old behaviour.
- 1.2.0 sanitizer keeps `controlledBy` when it is a non-empty string of at most 64 characters, otherwise drops it.

### 4. Focus history per device

Today `focusLog[bar][day]` is one entry, and `mergeFocusLogs` keeps the larger `focusMs` and `pomodoros`. Two devices that both focus on a bar the same day without seeing each other's entry lose the smaller one.

- In memory: `Doc.focusLog` keeps today's shape as the **legacy** part, and a new `Doc.deviceLogs: Record<deviceId, FocusLog>` holds per-device history. A device credits focus only into `deviceLogs[myId]`. Day totals (used by Stats, goals, streaks, the goal-met transition) come from one accessor, `dayEntry(doc, bar, day)` = legacy entry + sum over devices.
- Storage and sync: one record per bar and device, `dlog:<barKey>:<dev>` (browser-sync item and cross-device record kind `dlog`). Only its own device writes new focus into it, so merges are conflict-free: per day, keep the larger values. The legacy `log:<barKey>` record keeps the old max-merge and is no longer written by 1.2.0 devices for bars that have a controller.
- *Why a new `dlog:` prefix (found during implementation):* a 1.1.0 device loads every `log:*` browser-sync item, drops the keys it doesn't recognise, and then removes `log:` items it read but did not keep. `log:<bar>:<dev>` items would therefore be deleted by any 1.1.0 device. `dlog:` is outside both prefixes 1.1.0 removes (`bar:`, `log:`), and 1.1.0's cross-device sync ignores record kinds it doesn't know.
- *Who records time-driven phase ends (found during implementation):* every copy of a session advances on its own alarm, so with per-device history two devices would both count the same focus block. Rule: a user action (Pause, Skip, Reset, …) is recorded by the acting device, which becomes the controller; a phase that ends by time is recorded only by the controlling device; a bar without a controller (1.1.0 data) records into the shared legacy history, which merges by the larger value. Linked timers and counters are credited under the same rule, which also stops two devices from each adding the same block to a linked timer.
- Deleted bars: `planPush` deletes every `dlog:<bar>:*` record this device has pushed or applied once the bar has a deletion marker.
- Loading drops history days older than 90 days in every part (the legacy part is no longer trimmed by writes).
- Why separate records instead of a per-device map inside each day: `chrome.storage.sync` limits each item to 8 KB, and a 90-day history already uses about 5.6 KB, so a per-device map inside one record would overflow. Separate records each stay under the limit.
- `goalMs` per day: the larger of the stamped goals (normally all equal).
- Deleting a bar deletes its legacy and device records; trimming to 90 days applies per record; a record whose days all aged out is removed.
- *Compatibility:* 1.1.0 devices read and write only `log:<barKey>`, so they see only legacy and their own new focus until they update; 1.2.0 devices include anything 1.1.0 adds there. No data is lost.
- *Alternative considered:* add the totals when merging. Rejected: sync merges the same data repeatedly, so adding double-counts.

## Risks / Trade-offs

- [More sync items: one history record per bar and device] → a few bars on a few devices stays far below the 512-item `storage.sync` limit; records of devices no longer used age out after 90 days.

- [The user starts on laptop A and walks to laptop B without touching anything] → B stays silent until they press a control there. Documented in Help ("Sounds play on the device where you last used the Pomodoro").
- [Device id lost (profile reset)] → a new id; the old controller id matches nothing, so no device rings until the user acts. Mitigation: a bar whose controller has not acted for more than 24 h (`lastUsedAt`) rings everywhere again.
- [Users who relied on "goal met → one extra block"] → they now get a full session; Skip or Reset ends it early. Low risk.

## Migration Plan

No user action. Existing history stays in the legacy records and keeps counting; new focus goes to per-device records. There is no schema version change: `deviceLogs` is optional and defaults to empty. Rollback = previous build; the stray `controlledBy` field is ignored by 1.1.0.

## Open Questions

None.
