# Store listings — Progress Tracker (Chrome Web Store and Microsoft Edge Add-ons)

The same package (`progress-tracker-<version>.zip`) and the same text are used for both stores. Edge-specific fields are at the end.

**Publisher:** prod-apps
**Name:** Progress Tracker
**Category:** Productivity → Tools / Workflow & Planning
**Language:** English

## Short description (≤132 characters)

> Progress bars for counters, deadlines, timers and Pomodoro focus sessions. Hit daily goals — offline, private, synced.

(118 characters)

## Detailed description

Progress Tracker turns anything you're working toward into a progress bar you can see at a glance.

**Three kinds of bars**
• **Counter** — word counts, pages read, items collected. Quick buttons (−50 … +50) that you can customise per bar.
• **Due date** — see how much time has passed between a start and a deadline. Fills by itself.
• **Timer** — a Goal timer toward a duration you set, or a Simple timer that just counts up. Start and pause as you work; it keeps counting when the panel is closed or the browser restarts.

• **Pomodoro** — set a daily focus goal (say 2 hours) and it's split into 25-minute focus sessions with short breaks and a long break every fourth session (all adjustable). Breaks and pauses don't count toward the goal. Each Pomodoro bar keeps its own streak and 90-day history.

**Pomodoro extras**
• Skip, ±1 minute and reset controls; auto-start breaks and/or focus sessions.
• Pick the sound for the end of focus and the end of a break (four built-in sounds, preview, volume).
• Keyboard shortcuts to start/pause and skip (Alt+Shift+O / Alt+Shift+K, changeable in Chrome).
• Optionally add focus time to any of your timer and counter bars.
• Stats: today, last 7 and 30 days, current and best streak, completed sessions, and a 30-day chart per bar.
• Archive bars you're done with: hidden from the list, stats kept, restore any time.

**Made to stay out of your way**
• Opens in Chrome's side panel next to the page you're working on (or as a popup — your choice), plus a full-page view.
• Notification when a timer reaches its goal, a due date arrives, or a Pomodoro phase ends.
• The toolbar badge shows the minutes left — red while focusing, green on a break.
• Markdown notes on each bar, with headings, lists, task lists, tables, code and links, and a Preview tab.
• Drag to reorder (or use the keyboard), undo delete, light and dark themes.

**Your data stays yours**
• By default, bars are stored in your browser's own storage and sync through your browser account. No account, no server.
• Optional **Sync across devices**: keep the same bars and focus history in Chrome, Edge and on other computers. You sign in with an emailed link; everything is end-to-end encrypted on your device with a passphrase only you know, so nobody else (including the developer) can read it. Stored in the EU.
• No ads, no analytics, no tracking.
• Export and import a JSON backup at any time. Also imports exports from the original open-source progress-timer.

Progress Tracker is a modern rebuild of the open-source progress-timer by Peter Organisciak (MIT License). Users of the retired "Progress Bar Timer" Chrome App: that app's data can't be read by a new extension; recreate your bars or import a JSON export if you have one.

## Single purpose statement

Progress Tracker lets the user create and view progress bars for counters, deadlines, timers and Pomodoro focus sessions, and alerts them when a bar or focus phase reaches its end.

## Permission justifications

| Permission | Justification |
|---|---|
| `storage` | Saves the user's bars and settings in chrome.storage (sync, with a local backup/fallback) so they persist and sync between the user's own browsers. Nothing is sent anywhere else. |
| `alarms` | Schedules a background alarm at the moment a running timer, a due date or the current Pomodoro phase will end, so the extension can move to the next phase and notify the user while its views are closed, and refreshes the badge once per minute while something runs. |
| `notifications` | Shows a system notification when a timer reaches its goal, a due date arrives, or a Pomodoro focus/break phase ends. Can be turned off in Settings. |
| `sidePanel` | Shows the progress bars in Chrome's side panel (the default view when clicking the toolbar icon). |
| `offscreen` | Plays the sound the user selected when a Pomodoro phase ends. Manifest V3 service workers can't play audio, so a hidden offscreen document (reason `AUDIO_PLAYBACK`) is opened only for playback and closed afterwards. All sounds are bundled in the package. |

**Keyboard commands** (`commands` key, not a permission): "Start / pause the Pomodoro timer" (Alt+Shift+O, Ctrl+Shift+O on macOS) and "Skip the current Pomodoro phase" (Alt+Shift+K, Ctrl+Shift+K on macOS). Users can change them at chrome://extensions/shortcuts.

| Optional host permissions: `https://firestore.googleapis.com/*`, `https://identitytoolkit.googleapis.com/*`, `https://securetoken.googleapis.com/*` | Requested only when the user turns on the optional "Sync across devices" in Settings, and removed when they sign out. Used to sign in with an emailed link (Firebase Authentication) and to store the user's end-to-end encrypted bars in their own Cloud Firestore records. Never requested otherwise. |
| `externally_connectable` (`https://progress-tracker-prod-apps.web.app/*`) | Not a permission: lets the developer's own sign-in landing page hand the emailed sign-in link to the extension. Messages from any other site are blocked by the browser. |

No required host permissions. No remote code: all JavaScript, including the Firebase SDK, is bundled in the package. No `eval`.

## Privacy tab answers

- **Data collected (only if the user turns on the optional cross-device sync):**
  - **Personally identifiable information:** the email address, for sign-in.
  - **User content:** the user's bars, focus history and two settings. They're stored **end-to-end encrypted** and the developer can't read them.
  - Nothing is collected from users who don't turn sync on.
  - **Chrome Web Store:** tick "Personally identifiable information". For the encrypted user content, tick the category the dashboard offers for user-provided content, and describe it as end-to-end encrypted.
  - **Edge Partner Center:** declare the same. The privacy policy URL is required.
- **Certify:** not sold to third parties; not used for unrelated purposes; not used for creditworthiness/lending.
- **Privacy policy URL:** https://github.com/iqboladahamjonov/ProgressTracker/blob/main/PRIVACY.md (covers Chrome and Edge).

## Graphics (upload in this order)

| Dashboard field | File | Shows |
|---|---|---|
| Store icon (128×128) | `apps/extension/public/icons/icon-128.png` | App icon |
| Screenshot 1 (1280×800) | `store/screenshots/02-pomodoro-1280x800.png` | Pomodoro session in progress, counter, due date, linked timer |
| Screenshot 2 (1280×800) | `store/screenshots/04-pomodoro-editor-1280x800.png` | Pomodoro settings: goal, phase lengths, sound picker, linked bars |
| Screenshot 3 (1280×800) | `store/screenshots/05-bars-dark-1280x800.png` | Same bars in dark theme |
| Screenshot 4 (1280×800) | `store/screenshots/01-bars-1280x800.png` | Counter, due date, running timer, timer past its goal |
| Small promo tile (440×280) | `store/promo/promo-small-440x280.png` | Name, tagline, segmented plan |
| Edge store logo (300×300) | `store/promo/store-logo-300x300.png` | App icon at store size (Edge only; generated by `pnpm icons`) |

`store/screenshots/03-side-panel-dark-400x800.png` is for the README only (not a valid store size).

### How to take more 1280×800 screenshots

1. `pnpm build`, then load `apps/extension/dist` via chrome://extensions → Developer mode → Load unpacked.
2. Add a few realistic bars (a counter, a due date, a running timer, one past its goal to show the red state).
3. Open the full-page view (⤢ in the header) and set the window so the page area is exactly 1280×800
   (DevTools → device toolbar → Responsive 1280×800 → "Capture screenshot").
4. Suggested shots: (1) bar list, (2) a running Pomodoro bar with its segmented plan, (3) side panel next to a document, (4) the goal dialog / Pomodoro editor with sound picker, (5) Stats or dark theme.
5. Don't include personal data, other extensions' icons or browser UI chrome that isn't yours.

## Other dashboard fields

| Field | Value |
|---|---|
| Homepage URL | https://github.com/iqboladahamjonov/ProgressTracker |
| Support URL | https://github.com/iqboladahamjonov/ProgressTracker/issues |
| Privacy policy URL | https://github.com/iqboladahamjonov/ProgressTracker/blob/main/PRIVACY.md |
| Uses remote code? | No, all JavaScript is bundled in the package |
| Mature content | No |

## Microsoft Edge Add-ons (Partner Center)

| Field | Value |
|---|---|
| Category | Productivity |
| Description | The detailed description above (Edge needs at least 250 characters) |
| Short description | The short description above |
| Store logo | `store/promo/store-logo-300x300.png` |
| Screenshots / promo tile | Same files and order as for Chrome |
| Search terms | pomodoro, progress bar, timer, focus, deadline, counter, productivity |
| Website / support | https://github.com/iqboladahamjonov/ProgressTracker · …/issues |

### Notes for certification

> No account or sign-in needed. Click the toolbar icon to open the side panel. Add a bar → Pomodoro; set Focus and both breaks to 1 minute and press Start. After 1 minute a notification appears and a sound plays (the `offscreen` permission is used only for this audio). All data stays in browser storage; the extension makes no network requests.

In Edge, `chrome.storage.sync` syncs through the user's Microsoft account when Edge sync is on; the permission justifications above apply unchanged.
