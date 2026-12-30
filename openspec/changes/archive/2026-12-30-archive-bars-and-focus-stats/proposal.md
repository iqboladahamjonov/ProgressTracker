## Why

Deleting a Pomodoro bar erases its focus history immediately, so past totals in Stats shrink by time that was really spent, and there is no way to retire a bar while keeping its record. The Stats page also lacks a 30-day view, labels the 90-day 🍅 count as "total", and shows a blank page to people who only use timers without explaining why. Ships in 1.2.0.

## What Changes

- **Archive a bar** (any type), from the bar editor only. Archiving pauses a running bar (crediting focus so far), hides it from the main list, and stops its alarms, sounds, notifications and badge. Its history stays. Archived bars can be restored or deleted permanently. Pomodoro bars are restored from Stats; every archived bar is listed in Settings → Archived bars.
- **Links:** archived bars are not offered in "Also add focus time to", and existing links to them are skipped while archived.
- **Delete toast** adds a hint: "Archive instead keeps its stats."
- **Stats layout:** the table keeps one row per active Pomodoro bar, with columns Bar, Today, 7 d, 30 d, Streak, Best, 🍅 today / 30 d. Each row expands (▸) to details: goal met on N of the last 30 days, daily average, goal, 🍅 counts and a 30-day bar chart with goal-met days marked. An "Archived (n)" row, collapsed by default, lists archived Pomodoro bars the same way, with Restore and Delete permanently in their details.
- **Totals:** two footer rows, "All bars (active)" and "All bars (active + archived)" (a single "All bars" row when nothing is archived), each with Today, 7 d and 30 d.
- **Hint:** "Stats count Pomodoro focus only. Timers linked to a Pomodoro receive its focus time. History is kept for 90 days."
- On a narrow side panel the Best column is hidden (it is in the details).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `bar-management`: new Archive a bar requirement; Edit and delete a bar gains the archive hint in the delete toast.
- `focus-goals`: Focus history and stats (new layout, 30-day column, expandable details, archived section, active and all-bars totals, timers hint); Link to other bars (archived bars skipped).

## Impact

- `packages/core/src/types.ts` (`Bar.archivedAt?`), `schema.ts`, new `archiveBar` / `restoreBar` helpers, `pomodoro.ts` stats (`last30Ms`, `goalMetDays30`, `avg30Ms`, `pomodoros30`, `daily30` series; totals with and without archived bars), `creditLinked` skips archived bars.
- `packages/ui/src/StatsView.tsx` (rewrite), `BarEditor.tsx` (Archive button; link list), `App.tsx` (main list filter, toast hint), `Views.tsx` (Settings → Archived bars), `styles.css`.
- `apps/extension/src/sw.ts`: no alarms or badge for archived bars.
- No new dependency (chart drawn with CSS), no permission changes, no schema version bump.
- Builds on `fix-pomodoro-session-plan-and-ringing` (per-device focus history) and `add-simple-timer-and-markdown-notes`; all three ship as 1.2.0.
