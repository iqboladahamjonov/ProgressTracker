## Why

"Progress Bar Timer" (Chrome Web Store, ~4k users, last updated 19 May 2014) was a Chrome App, a platform Chrome no longer supports, so it no longer runs. The public source (github.com/organisciak/progress-timer, MIT, Peter Organisciak) is an unfinished 2015 AngularJS 1.4 rewrite. It doesn't build with current tooling (Bower/Grunt/Compass/PhantomJS), references missing files (`about.js`, `barsettings.js`, `bindtimestamptodate.js`), has no add-bar UI and no persistence (it loads a hard-coded `diss-export.json`). Users need a working replacement, published as **"Progress Tracker"**, that can also ship later to mobile (Android/iOS) and desktop (macOS/Windows).

## What Changes

- New TypeScript monorepo (pnpm workspaces) replacing the AngularJS code; the upstream clone in `_upstream/` stays read-only, and MIT attribution is preserved.
- Port the upstream bar logic faithfully:
  - three bar types: counter, clock and timer
  - percentile with count-down support and the over-range ("overextend") state
  - the `msToTimeString` / `msToTimeUnits` formatting rules and their unit tests
- Restore features visible in the 2014 store listing but missing from the repo:
  - counter quick-step buttons (−50…+50)
  - due-date clock bar
  - timer Start/Pause and Reset
  - edit and delete on each bar
  - "Add a new bar" card
  - header menu (Add bar / Settings / Help / Tips)
  - footer Force Sync
  - drag-to-reorder
- Persist bars; Export/Import JSON, including import of the upstream `diss-export.json` format.
- Ship as a Chrome Manifest V3 extension. The side panel is the default view; a popup (selectable in Settings) and a full-page tab are also available:
  - storage in `chrome.storage.sync`, falling back to `chrome.storage.local`
  - an alarm and notification when a bar reaches its end
  - a badge on the extension icon for the running timer
- Produce Chrome Web Store submission assets: icons, listing draft, privacy policy, permission justifications, upload zip.
- **Removed:** the Google Analytics snippet in upstream `index.html`; the Bootstrap, jQuery, lodash and moment dependencies.

## Capabilities

### New Capabilities
- `progress-bars`: the bar data model, the counter/clock/timer behaviours, percentile and over-range rules, and value label formatting.
- `bar-management`: creating, editing, deleting and reordering bars, persistence, schema versioning and migration, and JSON export/import.
- `chrome-extension`: the MV3 views (popup, tab, side panel), storage sync and fallback, background alarms and notifications, badge, permission and CSP limits.
- `store-publication`: icons, store listing, privacy policy, and building the upload zip.

### Modified Capabilities
<!-- None: openspec/specs/ is empty; this is the first change. -->

## Impact

- **New code:**
  - `packages/core`: framework-free logic plus the storage adapter interface
  - `packages/ui`: Preact components
  - `apps/extension`: MV3 manifest, service worker, views
  - `store/`, `PRIVACY.md`, `README.md`, `LICENSE`
- **Dependencies:**
  - pnpm, TypeScript, Vite, Preact, Vitest
  - a markdown renderer that sanitizes HTML, for bar notes
- **Chrome permissions:** `storage`, `alarms`, `notifications`, `sidePanel`
- **External accounts:** publishing needs a Chrome Web Store developer account (one-time $5). Publishing itself is a manual, user-approved step, not part of automated tasks.
- **Future:** the `apps/mobile` (Capacitor) and `apps/desktop` (Tauri v2) folders are reserved and documented only.
