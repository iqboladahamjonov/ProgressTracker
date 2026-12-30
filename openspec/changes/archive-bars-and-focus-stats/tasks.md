## 1. Archive (core)

- [x] 1.1 Add `archivedAt?: number` to `Bar` (`types.ts`); keep it in the `schema.ts` sanitizer when it is a finite positive number
- [x] 1.2 Add `archiveBar(doc, key, now)` (pauses a running timer or Pomodoro first, then sets `archivedAt` and `updatedAt`) and `restoreBar(doc, key, now)`
- [x] 1.3 Exclude archived bars in `lastUsedPomodoro`; make `creditLinked` skip archived targets while keeping the links
- [x] 1.4 Tests: archiving a running Pomodoro credits focus and clears its running state; archiving a running timer banks time; restore keeps history and position; archived link target not credited, credited again after restore; 1.1.0-shaped data loads

## 2. Archive (UI and extension)

- [x] 2.1 `BarEditor.tsx`: "Archive" button for existing bars; link list hides archived bars and notes "Archived bars are not credited"
- [x] 2.2 `App.tsx`: main list shows active bars only; delete toast hint "Archive instead keeps its stats."
- [x] 2.3 `Views.tsx`: Settings → "Archived bars" list (name, type, date) with Restore and Delete permanently (normal delete with Undo)
- [x] 2.4 `sw.ts`: no alarms (including clock bars), badge or commands for archived bars

## 3. Stats data

- [x] 3.1 Extend `barStats` with `last30Ms`, `pomodoros30`, `goalMetDays30`, `avg30Ms` and `daily30`; replace the 90-day "total"
- [x] 3.2 `allBarsFocus(doc, now, { includeArchived })` returning Today, 7 d and 30 d
- [x] 3.3 Tests: 30-day window boundaries (today plus 29 days back), goal-met count with goals changing between days, archived bars in and out of the totals

## 4. Stats view

- [x] 4.1 Rewrite `StatsView.tsx`: columns Bar, Today (✔, goal as title), 7 d, 30 d, Streak, Best, 🍅 today / 30 d; one `<tbody>` per bar with an expandable details row (`aria-expanded` button)
- [x] 4.2 Details: goal met N/30, average, goal, 🍅 today and 30 d, CSS 30-day chart with `role="img"` and a text label; Restore and Delete permanently for archived bars
- [x] 4.3 "Archived (n)" toggle row (collapsed, hidden when empty); footer rows "All bars (active)" and "All bars (active + archived)", or one "All bars" row
- [x] 4.4 Hint text about Pomodoro-only stats, linked timers and the 90-day history; the "only timers" empty state
- [x] 4.5 `styles.css`: details row, chart, greyed archived rows, container query hiding Best below 400 px, light and dark themes

## 5. Verification

- [x] 5.1 Headless Chrome: archive and restore a running Pomodoro, check alarms and badge; expand rows and Archived in Stats; side panel at 360 px
- [x] 5.2 Update Help (archiving) and README features; refresh the Stats screenshot
- [x] 5.3 `pnpm -r test`, typecheck, lint clean; `openspec validate --strict`
