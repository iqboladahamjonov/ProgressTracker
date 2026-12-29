## MODIFIED Requirements

### Requirement: Force Sync
The footer SHALL offer "Force Sync" (labelled "Sync now" when cross-device sync is on), which re-reads stored data, merges bars by `key` (keeping the newer `updatedAt`), respects deletion markers so that deleted bars are not restored, pushes and pulls cross-device changes when sync is on, writes the result back and reports the outcome.

#### Scenario: Conflicting edits
- **WHEN** the same bar was edited on two devices and Force Sync runs
- **THEN** the version with the later `updatedAt` is kept on both

#### Scenario: Deleted bar not restored
- **WHEN** a bar was deleted on this device and another copy still contains it with an older `updatedAt`
- **THEN** Force Sync keeps the bar deleted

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
