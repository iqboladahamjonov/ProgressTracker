# Chrome Web Store listing — Progress Tracker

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
• **Timer** — a stopwatch toward a goal duration. Start and pause as you work; it keeps counting when the panel is closed or the browser restarts.

• **Pomodoro** — set a daily focus goal (say 2 hours) and it's split into 25-minute focus sessions with short breaks and a long break every fourth session (all adjustable). Breaks and pauses don't count toward the goal. Each Pomodoro bar keeps its own streak and 90-day history.

**Pomodoro extras**
• Skip, ±1 minute and reset controls; auto-start breaks and/or focus sessions.
• Pick the sound for the end of focus and the end of a break (four built-in sounds, preview, volume).
• Keyboard shortcuts to start/pause and skip (Alt+Shift+O / Alt+Shift+K, changeable in Chrome).
• Optionally add focus time to any of your timer and counter bars.
• Stats: today, last 7 days, current and best streak, completed sessions.

**Made to stay out of your way**
• Opens in Chrome's side panel next to the page you're working on (or as a popup — your choice), plus a full-page view.
• Notification when a timer reaches its goal, a due date arrives, or a Pomodoro phase ends.
• The toolbar badge shows the minutes left — red while focusing, green on a break.
• Notes on each bar with simple formatting and links.
• Drag to reorder (or use the keyboard), undo delete, light and dark themes.

**Your data stays yours**
• Bars are stored in Chrome's own storage and sync between your signed-in Chrome browsers.
• No account, no servers, no analytics, no tracking.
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

No host permissions. No remote code: all JavaScript is bundled in the package. No `eval`.

## Privacy tab answers

- **Data collected:** none. (The developer does not collect or receive any user data.)
- **Certify:** not sold to third parties; not used for unrelated purposes; not used for creditworthiness/lending.
- **Privacy policy URL:** publish `PRIVACY.md` (e.g. as a GitHub page or raw file URL of this repository) and paste the URL.

## Graphics

| Asset | Size | Status |
|---|---|---|
| Store icon | 128×128 PNG | `apps/extension/public/icons/icon-128.png` |
| Screenshot 1 | 1280×800 PNG | `store/screenshots/02-pomodoro-1280x800.png` (Pomodoro session in progress, plus counter, due date and linked timer) |
| Screenshot 2 | 1280×800 PNG | `store/screenshots/01-bars-1280x800.png` (counter, due date, running timer, timer past its goal) |
| Screenshots 3–5 | 1280×800 PNG | Optional — see instructions below |
| README only | 400×800 PNG | `store/screenshots/03-side-panel-dark-400x800.png` (side panel, dark theme; not a valid store size) |
| Small promo tile | 440×280 PNG | Optional |

### How to take more 1280×800 screenshots

1. `pnpm build`, then load `apps/extension/dist` via chrome://extensions → Developer mode → Load unpacked.
2. Add a few realistic bars (a counter, a due date, a running timer, one past its goal to show the red state).
3. Open the full-page view (⤢ in the header) and set the window so the page area is exactly 1280×800
   (DevTools → device toolbar → Responsive 1280×800 → "Capture screenshot").
4. Suggested shots: (1) bar list, (2) a running Pomodoro bar with its segmented plan, (3) side panel next to a document, (4) the goal dialog / Pomodoro editor with sound picker, (5) Stats or dark theme.
5. Don't include personal data, other extensions' icons or browser UI chrome that isn't yours.
