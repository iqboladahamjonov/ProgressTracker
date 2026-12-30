## ADDED Requirements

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

## MODIFIED Requirements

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
