# bar-management Specification

## Purpose
Covers how users create, edit, delete and reorder bars, write markdown notes, and keep their data: versioned persistence with migration (including the original progress-timer export), JSON export/import, Force Sync, and the Settings, Help and Tips pages.
## Requirements
### Requirement: Add a bar
The system SHALL show an "Add a new bar" card and an "Add bar" header action that open an editor to choose type, name, note, start, end and (for counters) step values.

#### Scenario: Create a counter
- **WHEN** the user adds a counter named "Essay Word Count" with start 0 and end 5000
- **THEN** the bar appears in the list, is persisted, and shows 0 / 5000

### Requirement: Edit and delete a bar
Each bar SHALL have an edit (pencil) control that opens its editor, and a delete (×) control that removes the bar after confirmation or with an undo option. Deleting a bar SHALL record a deletion marker (bar key and time), kept for 90 days, which Import → Merge and Force Sync respect; Undo SHALL remove the marker.

#### Scenario: Rename
- **WHEN** the user edits a bar's name and saves
- **THEN** the new name is displayed and persisted, and `updatedAt` changes

#### Scenario: Delete with undo
- **WHEN** the user deletes a bar and chooses Undo within 5 s
- **THEN** the bar is restored at its original position and no deletion marker remains

#### Scenario: Merge import after delete
- **WHEN** the user deletes a bar and then imports an older export containing it with "Merge"
- **THEN** the bar stays deleted

### Requirement: Reorder bars
The user SHALL be able to reorder bars by drag-and-drop or with keyboard move-up and move-down actions, and the order SHALL be persisted.

#### Scenario: Keyboard reorder
- **WHEN** the user focuses a bar's handle and moves it up
- **THEN** it swaps with the bar above and the new order survives reload

### Requirement: Markdown notes
Bar notes SHALL be rendered as markdown with links, emphasis and lists. Raw HTML SHALL be sanitized and links SHALL open in a new tab with `rel="noopener noreferrer"`.

#### Scenario: Script injection
- **WHEN** a note contains `<script>alert(1)</script>`
- **THEN** no script runs and the text is shown inert or removed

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
The header SHALL provide Settings (theme light/dark/system, notifications on/off, export/import), Help (how each bar type works) and Tips, both as static in-app pages. There SHALL be no first-run onboarding flow.

#### Scenario: Theme switch
- **WHEN** the user picks Dark theme
- **THEN** every view uses dark colours and the choice is persisted

