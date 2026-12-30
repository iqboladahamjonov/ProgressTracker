## Context

`deleteBarWithMarker` (`packages/core/src/storage.ts`) removes the bar and its `focusLog` entry at once and records a deletion marker; Undo within 5 s restores both. Sync and Merge import delete a bar's history together with the bar. `StatsView.tsx` is a table of Pomodoro bars with Today, Last 7 days, Streak, Best and "🍅 today / total" (the total covers only the 90 days kept), plus an all-bars total. Timer bars have no daily history and are intentionally not part of Stats (a Simple timer left running would distort focus figures).

## Goals / Non-Goals

**Goals:**
- A way to retire a bar without losing its stats.
- 30-day figures and a clearer, still compact Stats table that fits the side panel.
- No sync or deletion-marker redesign; works with 1.1.0 devices.

**Non-Goals:**
- Timer statistics.
- CSV export.
- History beyond 90 days.

## Decisions

### 1. Archive = `archivedAt` on the bar

- `Bar.archivedAt?: number` (epoch ms); absent means active. The time lets Settings show "Archived 3 Dec". The bar stays a normal bar, so sync (newest `updatedAt` wins), export/import, Merge import and 90-day trimming need no change.
- `archiveBar(doc, key, now)`: if the bar is running, pause it first through the existing reducers (timer pause banks elapsed time; `pausePomodoro` credits focus so far), then set `archivedAt` and `updatedAt`. `restoreBar` clears `archivedAt` and leaves the bar paused.
- Archived bars are excluded from: the main list, `rebuildAlarms` (including clock bars, which are always "running"), the badge, `lastUsedPomodoro` (keyboard commands), and the editor's link list. `creditLinked` skips archived targets; the link itself is kept, so it works again after restore.
- *Alternative considered:* let Delete keep history under the bar's last name. Rejected: it conflicts with deletion markers (sync deletes a bar's history with it) and Delete should stay a real delete.
- *Compatibility:* 1.1.0 drops `archivedAt` on load and shows the bar as active. If the user edits it there, the flag is lost on sync. Accepted: no data loss.

### 2. Where archive actions live

- Archive: a button in the bar editor only ("Archive" next to Cancel/Save, for existing bars), no confirmation (it is reversible).
- Restore / Delete permanently: in Stats (details of an archived Pomodoro row) and in Settings → "Archived bars", which lists archived bars of every type with name, type and date. Delete permanently uses the normal delete with its 5-second Undo.
- Delete toast: "Deleted ‘X’. Undo · Archive instead keeps its stats." The hint is plain text; Archive is reached via the editor.

### 3. Stats computations

Extend `barStats` with `last30Ms`, `pomodoros30`, `goalMetDays30` (days in the last 30, including today if met), `avg30Ms` (`last30Ms / 30`), and `daily30: { day, focusMs, met }[]` oldest first. "🍅 total" becomes `pomodoros30`. `allBarsFocus(doc, now, { includeArchived })` returns Today, 7 d and 30 d. All figures read the per-device focus history introduced by `fix-pomodoro-session-plan-and-ringing` through its total accessor, so this change does not depend on the storage layout.

### 4. Stats layout

```
 Bar              Today   7 d    30 d   Streak  Best  🍅 today / 30 d
 ▸ 1-hour-focused 1:34✔  6:10  21:45   2 d     5 d     4 / 41
 ▾ Deep work      0:25   3:40   8:10   0 d     3 d     1 / 12
   ┌ Goal met 9/30 days · avg 0:16 · goal 2:00
   │ 🍅 today 1 · 30 d 12
   └ ▁▃▅▇▂▆█▃▁▅▇▇▃▂▁▅▆█▇▃▁▂▅▇▆▃▅▇█
 ▸ Archived (1)
 All bars (active)              1:59  9:50 29:55
 All bars (active + archived)   1:59 11:00 34:15   Goals and streaks are per bar.
```

- One `<tbody>` per bar: the summary row plus a details row (`colspan` all) rendered only when expanded. The toggle is a `<button aria-expanded aria-controls>` in the Bar cell. Several rows can be open; the state is view-only (not persisted).
- Today shows ✔ when met, with "Goal h:mm" as its `title`.
- "Archived (n)" is a toggle row, collapsed by default; when open it shows archived bars with the same columns, greyed, each expandable; their details add Restore and Delete permanently. Hidden when nothing is archived.
- Footer rows: "All bars (active)" and "All bars (active + archived)"; when no archived bar exists, a single "All bars" row.
- 30-day chart: 30 flex `<span>`s with heights relative to the largest day (minimum 1 px when > 0), goal-met days in the success colour, a `title` per bar ("12 Dec: 1:05 ✔"), and `role="img"` with `aria-label` "Goal met on 9 of the last 30 days". No chart library.
- Below 400 px the Best column is hidden with a container query; headings use "7 d" / "30 d".

## Risks / Trade-offs

- [Archived bars still occupy storage and sync items] → same as before archiving; the history still ages out after 90 days. Delete permanently remains available.
- [A user archives a linked timer and wonders why it stops growing] → the editor's link list notes "Archived bars are not credited"; restoring resumes crediting.
- [Wide table in the popup] → popup width is fixed at the side panel's typical width; the container query covers both.

## Migration Plan

None. `archivedAt` is optional; no schema bump.

## Open Questions

None.
