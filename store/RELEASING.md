# Releasing Progress Tracker (Chrome Web Store and Microsoft Edge Add-ons)

The same zip goes to both stores. Publishing is always done by hand in the store dashboards.
Store text and graphics: [listing.md](listing.md) (reference), [description.txt](description.txt) and
[short-description.txt](short-description.txt) (plain text, ready to paste), [screenshots/](screenshots/), [promo/](promo/).

## Release 1.2.0 at a glance

| | |
|---|---|
| Version | 1.2.0 (`apps/extension/public/manifest.json`) |
| Package | `progress-tracker-1.2.0.zip` (created by `pnpm zip`, 18 files including `LICENSE`) |
| Permissions | Unchanged from 1.1.0, so there are no new justifications or privacy answers |
| Data | No migration. 1.1.0 data loads as is; a 1.1.0 device keeps working next to 1.2.0 |
| Store text | Description updated (four bar types, Simple timer, Markdown notes, archive, 30-day stats, "New in 1.2") |
| Graphics | Five new store screenshots (plus a sixth for Edge); promo tile and icons unchanged |

## 1. Prepare the code

1. Merge the release branch into `main` (pull request, signed commits). Optionally archive the finished OpenSpec
   changes first (`/opsx:archive`) so `openspec/specs/` describes 1.2.0.
2. On a clean `main`:
   ```sh
   pnpm install --frozen-lockfile
   pnpm -r test && pnpm -r typecheck && pnpm lint
   pnpm build && pnpm zip
   ```
3. Check the zip: it contains `manifest.json` with `"version": "1.2.0"`, `LICENSE`, `sounds/*.mp3`, `sw.js`,
   `app.html`, `popup.html`, `offscreen.html`, `assets/` and `icons/`, and nothing else (no source maps, no `.env`).
   The zip is git-ignored. Don't upload it anywhere other than the two store dashboards: the Pixabay sounds may only
   be distributed inside the extension.

## 2. Smoke test before uploading

Load `apps/extension/dist` unpacked in both Chrome (chrome://extensions) and Edge (edge://extensions), with Developer
mode on:

- [ ] Export JSON from your installed 1.1.0, import it into the unpacked 1.2.0 with Merge: bars, notes and Stats history appear.
- [ ] Timer: switch a running timer to Simple and back; the time keeps counting and the goal is kept. The badge shows elapsed minutes for a running Simple timer.
- [ ] Note: write a heading, a task list and a table; check Preview and the card.
- [ ] Pomodoro with a 2-minute session goal and 1-minute phases: notification and sound at the end of focus; Skip the break, press Start, no sound for the skipped break. Reset after the goal is met plans the full session again.
- [ ] Archive a running Pomodoro from its editor: it leaves the list, its alarm stops, and it shows under Stats → Archived (1). Restore it from Settings → Archived bars.
- [ ] Stats in the side panel (narrow): the table fits and Best is hidden.
- [ ] Optional sync: sign in on two browsers and check focus time from both adds up in Stats.

## 3. Chrome Web Store

Developer Dashboard → Progress Tracker:

1. **Package** → Upload new package → `progress-tracker-1.2.0.zip`. The dashboard reads the version from the manifest.
2. **Store listing**:
   - Description: paste [description.txt](description.txt). The summary comes from the manifest, so it doesn't change.
   - Screenshots: remove the old ones, then upload in this order:
     1. `screenshots/02-pomodoro-1280x800.png`
     2. `screenshots/06-stats-1280x800.png`
     3. `screenshots/07-notes-simple-timer-1280x800.png`
     4. `screenshots/04-pomodoro-editor-1280x800.png`
     5. `screenshots/05-bars-dark-1280x800.png`
   - Small promo tile, icon, category and language: unchanged.
3. **Privacy practices**: no changes. The permissions and data use are the same as 1.1.0; review the page and save if
   the dashboard asks you to confirm.
4. **Submit for review**. You can let it publish automatically after approval, or choose to publish it yourself once it's approved.

## 4. Microsoft Edge Add-ons

Partner Center → Microsoft Edge → Overview → Progress Tracker → **Update**:

1. **Packages**: upload `progress-tracker-1.2.0.zip` and wait for validation.
2. **Availability**: unchanged.
3. **Properties**: unchanged (category Productivity; privacy policy, website and support URLs as in [listing.md](listing.md)).
4. **Store listings → English**:
   - Description: paste [description.txt](description.txt) (at least 250 characters).
   - Short description: [short-description.txt](short-description.txt).
   - Screenshots: the same five in the same order as for Chrome, plus `screenshots/01-bars-1280x800.png` as the sixth if you like.
   - Store logo `promo/store-logo-300x300.png` and promo tile unchanged. Search terms as in [listing.md](listing.md).
5. **Publish**, with the "Notes for certification" from [listing.md](listing.md) in the notes field.

## 5. After both are live

1. Tag the release on `main`: `git tag -s v1.2.0 -m "Progress Tracker 1.2.0"` and push the tag.
2. Optionally create a GitHub release from the tag using the release notes below. Don't attach the zip (see step 1.3).
3. Update a device that synced with 1.1.0 and check that its bars and history are still there.

Review usually takes a few hours to a few days in each store. If a reviewer asks about the `offscreen` permission or
the optional sync hosts, the justifications in [listing.md](listing.md) apply unchanged.

## Release notes 1.2.0

**New**
- Simple timer mode: a timer can count toward a goal (Goal timer) or just count up (Simple timer). Switch at any time; time already counted and the goal are kept. New Goal timers default to 1 hour.
- README-style Markdown notes with an Edit / Preview tab: headings, bold, italic, strikethrough, lists, task lists, tables, quotes, code and links. Images show as their description; links open in a new tab.
- Archive: hide a bar you're done with and keep its stats. Restore or delete it from Settings → Archived bars, or from its Stats details.
- Stats: 30-day focus column, goal-met days, average and a 30-day chart in expandable rows, an Archived section, and totals with and without archived bars.

**Fixed**
- Reset after the daily goal was met planned only one focus block; a session now always covers the full session goal.
- With several computers, a skipped break could still ring later on another one; only the computer you last used now plays sounds and shows notifications.
- Focus time from two computers on the same day no longer counts only the larger of the two.

**Other**
- The credit to the original progress-timer moved from the footer to Help → About; the MIT license now ships inside the package.
