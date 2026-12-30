## Why

Three improvements requested for 1.2.0. The footer on every view still links to the original project; the user wants the credit only in Help → About, worded as the project this one started from (the MIT notice stays in `LICENSE`). Timer bars always need a goal, so there is no way to simply count time up without a target. And notes support only a small Markdown subset with a long hint label, while users expect the Markdown they know from README files.

## What Changes

- **Footer and About:** remove the "Based on progress-timer by Peter Organisciak" footer link. Help → About keeps the credit, reworded: Progress Tracker started as a rebuild of progress-timer, which is no longer maintained. About also stops saying "Your data never leaves your browser", which is no longer accurate with optional sync. `LICENSE` (with the original copyright notice) is now included in the extension package.
- **Timer modes:** the Timer type gets a "Timer mode" choice: **Goal timer** (today's behaviour, h/m/s goal) or **Simple timer** (counts up, no goal input). Stored as a `goal` flag on the `timer` bar (`true` for Goal timers, including every timer from earlier versions; `false` for Simple timers), so no new bar type. A new Goal timer defaults to a 1-hour goal. Switching modes keeps elapsed time and running state. A Simple timer keeps its last goal hidden so switching back pre-fills it. The Simple timer card shows a large running time with no track. No goal-reached alarm or notification for Simple timers. The badge shows elapsed time for a running Simple timer.
- **Markdown notes:** the label becomes one line, "Note — markdown", with **Edit / Preview** tabs. The renderer switches to `markdown-it` with raw HTML off and supports GitHub-style Markdown: headings, bold, italic, strikethrough, nested lists, task lists (display only), blockquotes, inline and fenced code, tables, horizontal rules, links and bare URLs. Images render as their alt text, never fetched. Links stay limited to http(s) and mailto and open in a new tab.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `progress-bars`: Bar data model gains the optional timer `goal` flag; Timer bar requirement covers Goal and Simple modes and switching between them.
- `bar-management`: Add a bar (timer mode choice); Markdown notes (Edit/Preview tabs, GitHub-style syntax, no images); Settings, Help and Tips (no footer credit; About credit reworded).
- `chrome-extension`: Completion alerts skip Simple timers; Action badge shows elapsed time for a running Simple timer.
- `store-publication`: Upload package includes `LICENSE`.

## Impact

- `packages/core/src/types.ts`, `bar.ts` (`isComplete`, `projectedEnd`, `percentile` for Simple timers), `schema.ts` (sanitize `goal`), `format.ts` (elapsed badge text), `markdown.ts` (rewritten on `markdown-it`).
- `packages/ui/src/BarEditor.tsx` (mode radio, note tabs), `BarCard.tsx` / `ProgressTrack.tsx` (Simple timer display), `App.tsx` (footer), `Views.tsx` (About, Help), `styles.css` (note typography for headings, tables, code).
- `apps/extension/src/sw.ts` (alarms and badge), `vite.config.ts` or `scripts/zip.mjs` (ship `LICENSE`).
- New dependency: `markdown-it` (and `@types/markdown-it` for development) in `packages/core`; about 100 KB in the view bundles, none in the service worker.
- Docs: README feature list and screenshots, `store/listing.md` description. No new permissions, no schema version bump.
- Ships in 1.2.0 together with `fix-pomodoro-session-plan-and-ringing`.
