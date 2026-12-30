## 1. Footer, About and LICENSE

- [ ] 1.1 Remove the upstream link from the footer in `packages/ui/src/App.tsx`
- [ ] 1.2 Rewrite About in `packages/ui/src/Views.tsx` (credit reworded: started as a rebuild of progress-timer, no longer maintained, MIT License; data stays local unless encrypted sync is on; Pixabay sound credit kept)
- [ ] 1.3 Copy the repository `LICENSE` into `dist/` at build time (`apps/extension/vite.config.ts`); confirm `pnpm zip` lists it

## 2. Timer modes (core)

- [ ] 2.1 Add `goal?: boolean` to `Bar` in `types.ts`; in the `schema.ts` sanitizer default it to `true` for timers without it, keep a boolean value, and drop it from non-timers; editor default goal 1 hour
- [ ] 2.2 Add `isGoalTimer(bar)` to `bar.ts`; make `isComplete` false and `projectedEnd` null for Simple timers
- [ ] 2.3 Add `elapsedBadgeText(ms)` to `format.ts`
- [ ] 2.4 Tests: 1.1.0 timers load as Goal timers; mode switch keeps `current`, `running`, `progress` and `end`; Simple timers never complete; badge text boundaries (99 min, 100 min, 48 h)

## 3. Timer modes (UI and extension)

- [ ] 3.1 `BarEditor.tsx`: "Timer mode" radio (Goal timer / Simple timer); goal row and validation only for Goal timer; pre-fill the kept goal when switching back; mode change saved with `updateBar`
- [ ] 3.2 `BarCard.tsx` / `ProgressTrack.tsx`: Simple timer shows the large running time with Start/Pause and Reset, and no track or labels
- [ ] 3.3 `sw.ts`: no `end:` alarm for Simple timers; badge uses `elapsedBadgeText` for a running Simple timer
- [ ] 3.4 Help (`Views.tsx`): explain Goal and Simple timers

## 4. Markdown notes

- [ ] 4.1 Add `markdown-it` (and `@types/markdown-it` for development) to `packages/core`
- [ ] 4.2 Rewrite `markdown.ts` on markdown-it: `html: false`, `linkify`, `breaks`; link validation (http/https/mailto), new-tab links; image rule outputs alt text; task-list rule with disabled checkboxes
- [ ] 4.3 Tests: script and HTML injection, `javascript:` links, images not rendered as `<img>`, headings, nested lists, task lists, tables, fenced code, strikethrough; examples from the old renderer still render equivalently
- [ ] 4.4 `BarEditor.tsx`: "Note — markdown" label with Edit / Preview tabs (`role="tablist"`, keyboard accessible); textarea 4 rows; "Nothing to preview" when empty
- [ ] 4.5 `styles.css`: note typography for headings, tables, code, blockquotes and task lists in light and dark themes
- [ ] 4.6 Bundle check: markdown-it is not in `sw.js`; no `<img` or remote URL loading from notes

## 5. Release 1.2.0

- [ ] 5.1 Bump the version to 1.2.0 in `manifest.json` and the package files (together with `fix-pomodoro-session-plan-and-ringing`)
- [ ] 5.2 Update README features and screenshots, `store/listing.md` description, and the Help page
- [ ] 5.3 Headless Chrome check: create a Simple timer, switch modes on a running timer (the 4 h → Simple → 5 h scenario), render a README-style note in Preview and on the card, confirm the footer has no credit
- [ ] 5.4 `pnpm -r test`, typecheck, lint clean; `openspec validate --strict`; `pnpm build && pnpm zip`
