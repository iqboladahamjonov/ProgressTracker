## Context

The original app was analyzed with REA: a static JavaScript application graph of `_upstream/progress-timer/app` (Evidence `ev_16b86e37…`, summary `ev_82ff0c04…`). Within the parsed files, REA found no network endpoints, child processes or Electron IPC. Its limitations note one inline script in `index.html` that it did not analyze; manual review shows it is Google Analytics.

Behaviour lives in three files:
- `controllers/bar.js`: timer start/stop/reset, and the percentile and overextend rules
- `controllers/main.js`: a single 1 s `$interval` that runs only while a time-based bar is running
- `services/mstotime*.js` and `filters/formatprogress.js`: label formatting

Features that exist only in the 2014 store screenshots (counter steps, Force Sync, Settings/Help/Tips) come from the images, not from code. Their exact original behaviour is unknown.

## Goals / Non-Goals

**Goals:**
- Port the upstream bar maths and formatting exactly, with upstream's specs ported as tests.
- Bars survive popup close, browser restart and machine sleep with no drift.
- One core and UI codebase that the later mobile and desktop shells reuse unchanged.
- Pass Chrome Web Store review: minimal permissions, no remote code, no data collection.

**Non-Goals:**
- Building the Capacitor (Android/iOS) or Tauri (macOS/Windows) apps. Only placeholder folders and README notes are in scope.
- Account-based cloud sync or a backend. Sync is `chrome.storage.sync` plus manual export/import.
- Pomodoro sessions; they are a separate change, `add-pomodoro-focus-sessions`.
- Recreating the old logo, artwork or listing text.

## Decisions

1. **Monorepo layout**

   ```
   packages/core     pure TS: types, reducers, percentile, format, schema/migrate, StorageAdapter
   packages/ui       Preact components + CSS, depends on core
   apps/extension    MV3: popup.html, app.html (tab + side panel), sw.ts, chrome storage adapter
   apps/mobile       (reserved) Capacitor shell
   apps/desktop      (reserved) Tauri v2 shell
   ```

   Rationale: platform code stays at the edges. Alternative: a single extension package. Rejected because it would need splitting later for Capacitor and Tauri.

2. **Timestamps instead of ticks.** A running timer stores `progress.start` (epoch ms), and its value is computed as `current + (now − progress.start)`. A clock computes `Date.now()`. The UI tick (1 s, only while something is running) only re-renders; it never changes stored state. This matches what upstream's `updatePercentile` intended. The tick-based alternative breaks whenever the MV3 service worker or popup is suspended.

3. **Preact + Vite instead of React or Angular.** The bundle is small enough for a fast popup, has a JSX ecosystem, and also works in Capacitor and Tauri webviews.

4. **Storage adapter interface in core** (`load`, `save`, `subscribe`).
   - Extension: `chrome.storage.sync` plus `onChanged`. Each bar is stored under its own key so it stays within the 8 KB per-item limit.
   - Fallback: on a quota error, everything is written to `storage.local` and a "sync off" notice is shown.
   - Later platforms: Capacitor Preferences or a Tauri store file.

5. **Schema versioning.** The stored document is `{ schemaVersion, bars[], settings }`. A `migrate()` chain upgrades older documents. Version 0 is the upstream `diss-export.json` shape: `running` may be missing, and `progress: {current:null}`.

6. **Background alarms.** The service worker calculates when each running bar reaches its end, schedules one `chrome.alarms` alarm per bar, and on firing shows a `chrome.notifications` notification and recomputes the badge. All alarms are rebuilt on startup, on install and on every storage change.

7. **Formatting**
   - Clock: `Intl.DateTimeFormat` with `dateStyle: 'medium', timeStyle: 'short'`, matching moment's `lll` format without the moment dependency.
   - Timer: the upstream `msToTimeString` rules, ported exactly.
   - Upstream's duplicated `time.minutes || time.minutes` condition is redundant, not a bug. Changing it to test seconds would add a trailing space, because seconds are never shown when days > 0. Keep the behaviour and cover it with a "2 days" test.

8. **Markdown notes** are rendered with a small parser plus a sanitizer, with no raw HTML. This matches upstream's `markdown` filter combined with `ng-bind-html` sanitizing.

9. **Force Sync** means: read the latest stored document, merge by bar `key`, keeping the copy with the newer `updatedAt`, then write it back. It is a manual reconciliation; the original behaviour is unknown.

## Risks / Trade-offs

- [Chrome Apps users can't migrate their old data, because it lived in Chrome App storage we can't read] → Provide JSON import; state it in the listing.
- [The `chrome.storage.sync` quota (100 KB total, 512 items) runs out for heavy users] → Per-bar keys, local fallback, export.
- [MV3 alarms can be late by up to ~30 s and have a minimum period] → Alarms only trigger notifications; displayed values always come from timestamps.
- [Reusing the "Progress Bar Timer" name could confuse users of the dead listing] → The user chose "Progress Tracker" instead.
- ["Progress Tracker" is a generic name that other listings probably use, which hurts search visibility] → Name uniqueness isn't required. Use a descriptive short description such as "Progress bars, timers, deadlines and Pomodoro focus sessions", and check the store for duplicates before submitting.
- [Screenshot-derived features don't match the original exactly] → They're marked as reconstructions; the UI copies the style, not the assets.

## Migration Plan

1. Import the upstream `diss-export.json` or a user export through Settings → Import.
2. There are no previous extension versions to migrate from. Rollback is uninstalling, or re-importing an export.

## Resolved Decisions (answered by the user, 2026-12-28)

10. **Listing name: "Progress Tracker".** It's used in the manifest `name`, `store/listing.md`, the README and the About page. The repo and zip slug become `progress-tracker`.
11. **Side panel is the default view.** Clicking the toolbar icon opens the side panel (`chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`). Settings has "Toolbar click opens: Side panel | Popup". Choosing Popup turns off panel-on-click and sets `action.setPopup`. The full-page tab stays available from both views.
12. **Help and Tips are static in-app pages.** There's no first-run onboarding.

13. **Publisher: "prod-apps".** It uses the user's existing Chrome Web Store developer account, so the one-time registration fee is already paid. The account email is deliberately kept out of the repository; the store dashboard holds it.

## Open Questions

None outstanding.
