## Context

A timer bar is `{ type: 'timer', start: 0, end: goalMs, current, running, progress.start? }`; its value is `current + (now − progress.start)` while running. The editor requires a positive goal (`BarEditor.tsx`), the card draws a percentage track (`ProgressTrack.tsx`), and the service worker schedules an `end:` alarm at `projectedEnd` and shows remaining minutes in the badge.

Notes use a hand-written renderer (`packages/core/src/markdown.ts`): it escapes HTML first and supports paragraphs, flat lists, bold, italic, code and links. The editor label is "Note (markdown: **bold**, *italic*, [link](https://…), - list)".

Version 1.1.0 skips bars of unknown types when loading, and its storage save then removes their `bar:` keys, so a new bar type would be deleted by any 1.1.0 device still syncing.

## Goals / Non-Goals

**Goals:**
- Simple timer without a new bar type, safe with 1.1.0 devices.
- Lossless switching between Goal and Simple modes.
- README-style Markdown that stays safe (no HTML, no remote loads).

**Non-Goals:**
- WYSIWYG note editing or a formatting toolbar.
- Clickable task-list checkboxes.
- Raising the 2,000-character note limit (it keeps each bar within the 8 KB `storage.sync` item quota).
- Laps or split times for Simple timers.

## Decisions

### 1. Timer mode = `goal` flag on `timer`

- `Bar.goal?: boolean`, meaningful only for `timer`. Every timer is saved with an explicit value: `true` for a Goal timer, `false` for a Simple timer. Timers shipped in 1.0/1.1 were all goal timers, so when loading, a timer without the field gets `goal: true`.
- A new Goal timer pre-fills a 1-hour goal (was 25 min).
- `end` keeps the last goal (default 1 hour for a new Simple timer) so switching back pre-fills it. `current` and `progress` are untouched by a mode switch, so a running timer keeps running.
- Core helpers: `isGoalTimer(bar)`. For Simple timers `isComplete` is false, `projectedEnd` is null, and percentile isn't used by the UI.
- Editor: under Type = Timer, a "Timer mode" radio group (Goal timer / Simple timer). The Goal h/m/s row and its validation appear only for Goal timer. Changing the mode is an ordinary edit (`updateBar`), not a type change, so the bar keeps its key, order and elapsed time.
- Card: a Simple timer shows the value with `msToTimeString` in large type (the Pomodoro countdown style), with Start/Pause and Reset, and no track or start/end labels.
- Pomodoro "Also add focus time to" already lists every `timer`, so Simple timers can be linked without change.
- *Alternative considered:* a new `stopwatch` type. Rejected: 1.1.0 devices would delete it from browser sync.
- *Compatibility:* 1.1.0 shows a Simple timer as a Goal timer with its hidden goal, and its sanitizer drops `goal` if it rewrites the bar (only when the user acts on that bar there). Accepted: no data loss, worst case the mode flips back.

### 2. Badge for a Simple timer

When the badge falls through to the first running timer and it's a Simple timer, it shows elapsed time with a new `elapsedBadgeText(ms)` ("12" minutes under 100 min, then "3h", then "2d"), on the existing timer colour. *Alternative:* no badge. Rejected: it's useful to see a timer running.

### 3. Markdown with `markdown-it`

- `new MarkdownIt({ html: false, linkify: true, typographer: false, breaks: true })`; `breaks: true` keeps today's single-newline-as-line-break behaviour.
- `validateLink`: allow only `http:`, `https:` and `mailto:`. Link renderer adds `target="_blank" rel="noopener noreferrer"`.
- Image rule overridden to output the escaped alt text, so nothing is ever fetched (CSP `img-src` stays `'self'`).
- Task lists: a small core rule turns a leading `[ ]` / `[x]` in list items into a disabled checkbox. No plugin dependency.
- Tables and strikethrough are built into markdown-it.
- `renderMarkdown(source): string` keeps its signature. The output is used with `dangerouslySetInnerHTML` as today; safety comes from `html: false` plus link validation, and tests cover injection cases.
- Lives in `packages/core`, which is imported by the views only. The service worker never renders notes, and a bundle check confirms markdown-it isn't in `sw.js`.
- *Alternative considered:* extend the hand-written renderer. Rejected: nested lists, tables and fenced code would mean writing a parser. *Alternative:* `marked` + DOMPurify. Rejected: two dependencies, and safety would rely on sanitizing afterwards rather than never generating HTML.

### 4. Note editor tabs

The label row reads "Note — markdown", with "Edit | Preview" tabs on the right (`role="tablist"`). Edit shows the textarea (4 rows, resizable); Preview shows the rendered note with the same styles as the card, or "Nothing to preview" when empty. Edit is the default tab when the editor opens. Styles scale headings down to suit a card (h1 1.25 em … h6 0.9 em), and add table borders, code background and blockquote rule, in both themes.

### 5. Footer, About and LICENSE

- Remove the footer link; the footer keeps Sync and the status text.
- About: "Progress Tracker started as a rebuild of progress-timer by Peter Organisciak (link), which is no longer maintained, used under the MIT License. Your data stays in your browser unless you turn on end-to-end encrypted sync. Sounds by universfield and transcendedlifting on Pixabay (Pixabay Content License)."
- Copy the repository `LICENSE` into `dist/` at build time (a Vite plugin next to `copySounds`), so the store zip contains it. README credits stay unchanged.

## Risks / Trade-offs

- [markdown-it adds about 100 KB to the views] → acceptable for a local extension; the service worker is unaffected.
- [Existing notes render a little differently] (for example `_x_` inside words, or `breaks`) → keep `breaks: true`; add tests that the old renderer's examples render the same or equivalent.
- [Mode flag lost on a 1.1.0 device] → described above; it resolves when that device updates.

## Migration Plan

None beyond the load-time default: a timer without `goal` is loaded as `goal: true` and written with it on its next save. No schema bump.

## Open Questions

None.
