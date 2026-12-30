# bar-management Specification

## Purpose
Covers how users create, edit, delete and reorder bars, write markdown notes, and keep their data: versioned persistence with migration (including the original progress-timer export), JSON export/import, Force Sync, and the Settings, Help and Tips pages.
## Requirements
### Requirement: Add a bar
The system SHALL show an "Add a new bar" card and an "Add bar" header action that open an editor to choose type, name, note, start, end and (for counters) step values. For the Timer type the editor SHALL offer a "Timer mode" choice of Goal timer (default, pre-filled with a 1-hour goal; requires an hours/minutes/seconds goal longer than zero) or Simple timer (no goal input).

#### Scenario: Create a counter
- **WHEN** the user adds a counter named "Essay Word Count" with start 0 and end 5000
- **THEN** the bar appears in the list, is persisted, and shows 0 / 5000

#### Scenario: Create a Simple timer
- **WHEN** the user adds a Timer named "Reading", chooses Simple timer and saves without entering a goal
- **THEN** the bar is saved as a timer with `goal: false` and shows 0 elapsed, ready to start

#### Scenario: Goal timer needs a goal
- **WHEN** the user chooses Goal timer and leaves the goal at 0 h 0 min 0 s
- **THEN** saving is blocked with "The goal must be longer than zero."

### Requirement: Edit and delete a bar
Each bar SHALL have an edit (pencil) control that opens its editor, and a delete (×) control that removes the bar after confirmation or with an undo option. The undo message SHALL mention that archiving instead keeps the bar's stats. Deleting a bar SHALL record a deletion marker (bar key and time), kept for 90 days, which Import → Merge and Force Sync respect; Undo SHALL remove the marker.

#### Scenario: Rename
- **WHEN** the user edits a bar's name and saves
- **THEN** the new name is displayed and persisted, and `updatedAt` changes

#### Scenario: Delete with undo
- **WHEN** the user deletes a bar and chooses Undo within 5 s
- **THEN** the bar is restored at its original position and no deletion marker remains

#### Scenario: Delete hint
- **WHEN** the user deletes a bar
- **THEN** the toast reads "Deleted ‘<name>’." with Undo and the hint "Archive instead keeps its stats."

#### Scenario: Merge import after delete
- **WHEN** the user deletes a bar and then imports an older export containing it with "Merge"
- **THEN** the bar stays deleted

### Requirement: Reorder bars
The user SHALL be able to reorder bars by drag-and-drop or with keyboard move-up and move-down actions, and the order SHALL be persisted.

#### Scenario: Keyboard reorder
- **WHEN** the user focuses a bar's handle and moves it up
- **THEN** it swaps with the bar above and the new order survives reload

### Requirement: Markdown notes
The note field SHALL be labelled "Note — markdown" on one line and SHALL offer Edit and Preview tabs; Preview SHALL show the note exactly as the bar card renders it. Notes SHALL be rendered as GitHub-style Markdown: headings, bold, italic, strikethrough, ordered, bullet and nested lists, task lists (shown as disabled checkboxes), blockquotes, inline code and fenced code blocks, tables, horizontal rules, links and bare URLs, with single line breaks kept. Raw HTML SHALL never be rendered as HTML. Images SHALL be shown as their alt text and never loaded. Links SHALL be limited to http(s) and mailto and SHALL open in a new tab with `rel="noopener noreferrer"`.

#### Scenario: Script injection
- **WHEN** a note contains `<script>alert(1)</script>`
- **THEN** no script runs and the text is shown inert or removed

#### Scenario: README-style note
- **WHEN** a note contains a `## Heading`, a nested bullet list, a `- [x] done` item, a two-column table and a fenced code block
- **THEN** each is rendered as a heading, nested list, checked disabled checkbox, table and code block

#### Scenario: Unsafe link
- **WHEN** a note contains `[click](javascript:alert(1))`
- **THEN** it is not rendered as a link

#### Scenario: Image not loaded
- **WHEN** a note contains `![chart](https://example.com/x.png)`
- **THEN** the text "chart" is shown and no request is made to example.com

#### Scenario: Preview tab
- **WHEN** the user types `**bold**` in the note and switches to Preview
- **THEN** "bold" is shown in bold, and switching back to Edit shows the original text

### Requirement: Versioned persistence and migration
The stored document SHALL be `{ schemaVersion, bars, settings }`, and loading SHALL run a migration chain that upgrades any older version, including the upstream `diss-export.json` shape (version 0), to the current version.

#### Scenario: Upstream export import
- **WHEN** the user imports the upstream `diss-export.json`
- **THEN** all bars are created; timers with a missing `running` get `running=false` unless `progress.start` is set; clocks get `running=true`; extra fields such as `curly` and `barWidth` are ignored

#### Scenario: Invalid file
- **WHEN** the user imports a file that is not valid JSON or fails schema validation
- **THEN** existing data is unchanged and an error explains why

### Requirement: Export and import
Settings SHALL provide Export (download the current document as JSON) and Import (replace, or merge by bar `key`).

#### Scenario: Round trip
- **WHEN** the user exports and then imports into an empty profile
- **THEN** every bar and setting is identical to the original

### Requirement: Force Sync
The footer SHALL offer "Force Sync" (labelled "Sync now" when cross-device sync is on), which re-reads stored data, merges bars by `key` (keeping the newer `updatedAt`), respects deletion markers so that deleted bars are not restored, pushes and pulls cross-device changes when sync is on, writes the result back and reports the outcome.

#### Scenario: Conflicting edits
- **WHEN** the same bar was edited on two devices and Force Sync runs
- **THEN** the version with the later `updatedAt` is kept on both

#### Scenario: Deleted bar not restored
- **WHEN** a bar was deleted on this device and another copy still contains it with an older `updatedAt`
- **THEN** Force Sync keeps the bar deleted

### Requirement: Settings, Help and Tips
The header SHALL provide Settings (theme light/dark/system, notifications on/off, export/import), Help (how each bar type works, including both timer modes) and Tips, both as static in-app pages. There SHALL be no first-run onboarding flow. The footer SHALL NOT link to or name the upstream project. Help → About SHALL credit it as the project Progress Tracker started from ("a rebuild of progress-timer by Peter Organisciak, which is no longer maintained", MIT License, linked). The original copyright notice SHALL remain in `LICENSE`.

#### Scenario: Theme switch
- **WHEN** the user picks Dark theme
- **THEN** every view uses dark colours and the choice is persisted

#### Scenario: Credit only in About
- **WHEN** the user views the footer and then Help → About
- **THEN** the footer has no upstream credit, and About names progress-timer by Peter Organisciak as the no-longer-maintained project it started from, with a link

### Requirement: Archive a bar
The bar editor SHALL offer "Archive" for an existing bar of any type. Archiving SHALL pause a running bar first (crediting Pomodoro focus or banking timer time up to that moment), then record `archivedAt` on the bar. An archived bar SHALL be hidden from the main list and SHALL get no alarms, sounds, notifications, badge or keyboard commands; its focus history SHALL be kept. Archived bars SHALL be listed in Settings → "Archived bars" (name, type, date archived) with Restore and Delete permanently; archived Pomodoro bars SHALL also offer these actions in Stats. Restore SHALL return the bar to the main list, paused. Delete permanently SHALL behave like deleting a bar, including the 5-second Undo.

#### Scenario: Archive a running Pomodoro
- **WHEN** the user archives a Pomodoro bar 10 minutes into a focus block
- **THEN** the 10 minutes are credited, the bar disappears from the main list, its alarm is cleared, and it appears in Stats under "Archived" with its history

#### Scenario: Archive a clock bar
- **WHEN** the user archives a due-date bar
- **THEN** no due-date notification is shown for it

#### Scenario: Restore
- **WHEN** the user restores an archived bar from Settings → Archived bars
- **THEN** it reappears in the main list at its previous position, paused, with its history unchanged

#### Scenario: Delete permanently
- **WHEN** the user deletes an archived Pomodoro bar permanently and does not press Undo
- **THEN** the bar and its history are removed and a deletion marker is recorded

#### Scenario: Older version
- **WHEN** a device running 1.1.0 loads an archived bar
- **THEN** the bar loads as an active bar and no data is lost

