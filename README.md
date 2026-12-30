# Progress Tracker

**Progress bars for counters, deadlines, timers and Pomodoro focus sessions — a browser extension for Chrome and Edge that keeps everything you're working toward visible at a glance.**

<p align="center">
  <img src="store/screenshots/02-pomodoro-1280x800.png" alt="Full-page view: a Pomodoro bar in its second focus session with a segmented plan and a 3-day streak, a second Pomodoro bar ready to start, a word-count counter, a due-date bar and a timer fed by focus sessions" width="760">
  &nbsp;
  <img src="store/screenshots/03-side-panel-dark-400x800.png" alt="The same bars in the browser's side panel, dark theme" width="230">
</p>

## Features

- **Counters** for word counts, pages, items… with quick-step buttons (−50 … +50, customisable per bar).
- **Due dates** that fill by themselves as time passes between a start and a deadline.
- **Timers** that keep counting while the panel is closed or the browser restarts: a **Goal timer** fills a bar toward a goal duration, a **Simple timer** just counts up. Switch modes at any time without losing time.
- **Pomodoro focus sessions.** Set a daily goal (say 2 hours) and it's split into 25-minute focus blocks with short breaks and a long break after every fourth. Everything is adjustable.
  - Only focus time counts toward the goal; breaks and pauses don't.
  - Each Pomodoro bar has its own daily goal, streak and 90-day history.
  - Controls: start/pause, skip, ±1 minute and reset.
  - Optional auto-start for breaks and for focus sessions.
  - A choice of sound for the end of focus and the end of a break.
  - Keyboard shortcuts (Alt+Shift+O to start/pause, Alt+Shift+K to skip; changeable in the browser).
  - Credit focus time to any number of your timer and counter bars.
- **Notifications** when a timer reaches its goal, a due date arrives or a Pomodoro phase ends. The toolbar badge shows the minutes left (or the elapsed time of a Simple timer).
- **Side panel by default**, plus a popup (optional) and a full-page view.
- **Archive** bars you're done with: they leave the main list but keep their focus stats; restore them any time.
- **Focus stats**: today, 7 and 30 days, streaks and pomodoros per Pomodoro bar, with an expandable 30-day chart and totals with or without archived bars.
- README-style Markdown notes with Edit / Preview (headings, lists, task lists, tables, code, links), drag-to-reorder (or keyboard), undo delete, light and dark themes.
- **Private by design:** no ads, no analytics. By default there's no account and no server: data lives in the browser's own extension storage and syncs through Chrome or Edge sync. JSON export/import is built in, and it also imports exports from the original progress-timer.
- **Optional sync across devices** (Chrome ↔ Edge ↔ other computers). Sign in with an emailed link. Everything is end-to-end encrypted on your device with a sync passphrase (plus a recovery key) before it's stored in Firebase in the EU, so the server can't read your bars.

## Install

- **Chrome:** [Chrome Web Store](https://chromewebstore.google.com/detail/progress-tracker/dmehnpaobpcgaombbpfnkljcfcchjkie)
- **Edge:** [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/progress-tracker/kikpdgmgbcdkjeibplnpnpkjfegmenon)

Or build it from source and load it unpacked (below).

## Build from source

Requirements: [Node.js](https://nodejs.org/) 20 or newer and [pnpm](https://pnpm.io/) 10. Without a global pnpm, prefix commands with `npx -y pnpm@10`.

The four Pomodoro sounds are from Pixabay and aren't stored in this repository because of their licence. Download them into `sounds/` first; [sounds/README.md](sounds/README.md) lists the exact files.

```bash
pnpm install
pnpm build       # → apps/extension/dist
```

Then load it in Chrome or Edge:

1. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
2. Click **Load unpacked** and choose `apps/extension/dist`.
3. Click the Progress Tracker toolbar icon. The side panel opens; Settings → "Toolbar click opens" switches to a popup.

Other scripts:

```bash
pnpm test        # unit tests: core logic (including the original project's ported specs) and storage
pnpm typecheck
pnpm lint
pnpm zip         # → progress-tracker-<version>.zip for the Chrome Web Store and Edge Add-ons
pnpm icons       # regenerate the icons (scripts/make-icons.mjs)
pnpm --filter @progress-tracker/extension dev   # rebuild on change, then reload in chrome://extensions
```

## Project structure

```
packages/core     framework-free logic: bar model, Pomodoro planner and state machine, formatting,
                  schema/migration, storage interface. Fully unit tested.
packages/ui       Preact components and CSS (bar list, Pomodoro card, editor, settings, stats, help)
apps/extension    Manifest V3 extension (Chrome, Edge): side panel, popup, full-page view, service worker, offscreen audio
apps/mobile       planned: Capacitor app for Android and iOS (notes only)
apps/desktop      planned: Tauri app for macOS and Windows (notes only)
openspec/         specifications (OpenSpec) describing the required behaviour, plus archived changes
store/            store listing text, screenshots and promo images (Chrome and Edge)
scripts/          icon generator and packaging script
firebase/         Firestore rules (+ tests), sign-in landing page, setup guide for the sync backend
```

## How it works

- **Timestamps, not ticks.** A running timer stores when it started; its value is always computed as `current + (now − start)`. It survives a closed panel, a suspended service worker or a browser restart, and never drifts.
- **Storage.** Each bar is its own `chrome.storage.sync` item, with a full backup copy in `chrome.storage.local`. If the browser's sync quota is full, the extension keeps working locally and says so. **Force Sync** re-reads both copies and merges them bar by bar, and the most recently edited copy wins.
- **Background.** The service worker schedules a `chrome.alarms` alarm for each timer, due date and Pomodoro phase end. It sends notifications and keeps the badge up to date.
- **Pomodoro.** [packages/core/src/pomodoro.ts](packages/core/src/pomodoro.ts) contains three pure, tested pieces:
  - a planner that splits the rest of today's goal into focus blocks and breaks;
  - a phase state machine that catches up correctly after sleep or a restart;
  - a per-bar daily focus log.

  Only the service worker saves phase changes, so each phase end gives exactly one notification and one sound. The sound plays from an offscreen document, because MV3 service workers can't play audio.
- **Platform-independent core.** `packages/core` and `packages/ui` have no browser-extension dependencies. Mobile and desktop apps only need a storage adapter and a thin shell.

- **Cross-device sync** (opt-in):
  - [packages/core/src/sync.ts](packages/core/src/sync.ts) splits the data into records (one per bar, one per focus history, and the settings), merges them, and uses deletion markers so deleted bars don't come back.
  - [packages/core/src/crypto.ts](packages/core/src/crypto.ts) encrypts each record with AES-256-GCM, using a data key protected by PBKDF2 (the passphrase) and by a recovery key.
  - The service worker ([apps/extension/src/sync/](apps/extension/src/sync/)) talks to Firebase Authentication (email link) and Cloud Firestore Lite, and pulls every minute while a view is open.
  - The backend rules, the sign-in page and the setup guide are in [firebase/](firebase/SETUP.md).

Permissions used: `storage`, `alarms`, `notifications`, `sidePanel`, `offscreen`. The sync service's host permissions are optional, requested only when you turn sync on. No remote code. See [PRIVACY.md](PRIVACY.md).

## Roadmap

- Android and iOS app (Capacitor), with local notifications for each phase end.
- macOS and Windows app (Tauri), with a tray / menu-bar countdown.
- Google and Microsoft sign-in buttons for sync.
- Reuse the same encrypted sync in the mobile and desktop apps.

## Contributing

Issues and pull requests are welcome. Please run `pnpm test`, `pnpm typecheck` and `pnpm lint` before opening a pull request. Behaviour changes should update the matching spec in [openspec/specs/](openspec/specs/).

## Credits

- Inspired by and based on [progress-timer](https://github.com/organisciak/progress-timer) by [Peter Organisciak](https://github.com/organisciak), MIT License.
- Sounds by universfield and transcendedlifting on [Pixabay](https://pixabay.com/), under the Pixabay Content License. See [ASSETS.md](ASSETS.md).

## License

[MIT](LICENSE) © 2015 Peter Organisciak (original progress-timer) and 2026 prod-apps (Progress Tracker).
