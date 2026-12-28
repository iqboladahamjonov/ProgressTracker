## 1. Monorepo setup

- [x] 1.1 Create pnpm workspace (`packages/core`, `packages/ui`, `apps/extension`) with TypeScript strict, ESLint, Prettier and Vitest
- [x] 1.2 Add `LICENSE` (MIT, keeping the original author's attribution) and a root `README.md` skeleton
- [x] 1.3 Reserve `apps/mobile` (Capacitor) and `apps/desktop` (Tauri v2) folders with README-only build notes

## 2. Core: bar model and maths

- [x] 2.1 Define `Bar`, `BarType`, `Doc { schemaVersion, bars, settings }` types and a validator
- [x] 2.2 Implement `percentile()` / `overextend` with count-down support
- [x] 2.3 Implement timer start/pause/reset reducers that use `progress.start` timestamps, with the "start while started" recovery
- [x] 2.4 Implement the clock and counter reducers (quick steps, direct entry)
- [x] 2.5 Port `msToTimeUnits` and `msToTimeString` with identical output (including "2 days" with no trailing space); port the upstream specs from `_upstream/progress-timer/test/spec` as Vitest tests
- [x] 2.6 Implement clock formatting with `Intl.DateTimeFormat`
- [x] 2.7 Implement the `migrate()` chain, including v0 (upstream `diss-export.json`), with a fixture test using the real upstream file
- [x] 2.8 Define the `StorageAdapter` interface, write an in-memory adapter, and implement merge-by-key (Force Sync logic)

## 3. UI components

- [x] 3.1 Build the bar card: header, markdown note (sanitized), ARIA progressbar, value label at the fill edge, start/end labels, over-range style
- [x] 3.2 Add per-type controls: counter quick steps, timer Start/Pause and Reset, clock start/end display
- [x] 3.3 Build the bar editor (add/edit), delete with undo, and the "Add a new bar" card
- [x] 3.4 Add drag-and-drop and keyboard reorder
- [x] 3.5 Build the header menu (Add bar, Settings, Help, Tips) and the footer (Force Sync, attribution)
- [x] 3.6 Build the Settings view (theme, notifications, toolbar-click target, export/import) and the static Help and Tips pages (no onboarding)
- [x] 3.7 Add light and dark themes styled after the original look (dark header, white cards, thick black fill)
- [x] 3.8 Run the 1 s refresh only while a timer or clock is running

## 4. Chrome extension

- [x] 4.1 Write the MV3 manifest (side panel default, popup, tab page; permissions `storage`, `alarms`, `notifications`, `sidePanel`; icons)
- [x] 4.2 Implement a `chrome.storage.sync` adapter with per-bar keys, `onChanged` subscription and local fallback on quota errors
- [x] 4.3 Service worker: rebuild alarms on install, startup and storage change; notify on fire; badge updates
- [x] 4.4 Wire the side panel (default on toolbar click), popup and tab entry points; add the "Toolbar click opens" setting (setPanelBehavior / setPopup); add "Open in tab" and "Open side panel" actions
- [x] 4.5 Vite multi-entry build to `apps/extension/dist`; `pnpm build` at the root

## 5. Store assets

- [x] 5.1 Generate original icons (16/32/48/128)
- [x] 5.2 Add a `pnpm zip` script that produces `progress-tracker-<version>.zip` with no maps or dev files
- [x] 5.3 Write `store/listing.md` (descriptions, single purpose, permission justifications, screenshot instructions)
- [x] 5.4 Write `PRIVACY.md`
- [x] 5.5 README: dev, build, load unpacked, publishing checklist (name "Progress Tracker", publisher "prod-apps", account already registered), mobile/desktop roadmap with the store accounts and signing they need

## 6. Verification

- [x] 6.1 `pnpm test`: all core tests pass, including the ported upstream specs
- [x] 6.2 `pnpm build` and `pnpm zip` succeed; check the manifest has no extra permissions or host permissions
- [x] 6.3 Load the unpacked extension in Chrome (headless if possible) and screenshot the side panel and popup; report anything that couldn't be verified
- [x] 6.4 Manual check: a timer keeps counting across side panel or popup close and browser restart; a notification fires at the end
