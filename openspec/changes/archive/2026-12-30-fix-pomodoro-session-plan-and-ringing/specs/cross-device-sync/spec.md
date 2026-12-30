## MODIFIED Requirements

### Requirement: Conflict resolution
For bar and settings records the version with the newer `updatedAt` SHALL win, ties broken by device ID. Focus history SHALL be stored per device: each device SHALL write its own focus to its own history record for each bar, and a day's total for a bar SHALL be the sum of every device's entry for that day plus any history saved by earlier versions. Records from the same device SHALL be merged day by day keeping the larger values, and history saved by earlier versions SHALL keep being merged day by day by its larger focus total and pomodoro count. A phase that ends by time SHALL be recorded only by the bar's controlling device; a user action SHALL be recorded by the device where it happens. Per-device history SHALL use record and storage names that version 1.1.0 neither reads nor removes.

#### Scenario: Same bar edited on two devices
- **WHEN** a bar is renamed on laptop A at 10:00 and on laptop B at 10:05 while both are offline, and both come back online
- **THEN** both devices end with the 10:05 name

#### Scenario: Focus on two devices the same day
- **WHEN** 50 minutes of focus are logged on laptop A and 30 minutes on laptop B for the same bar and day, neither having synced in between
- **THEN** after syncing, both devices show 80 minutes for that day, and syncing again does not change it

#### Scenario: History from an earlier version
- **WHEN** a bar has 40 minutes today saved by version 1.1.0 and the user then focuses 20 more minutes on a 1.2.0 device
- **THEN** today's total for the bar is 60 minutes

#### Scenario: Both devices advance the same session
- **WHEN** a focus block started on laptop A ends while laptop B also has the running session and advances its copy
- **THEN** the block is counted once, by laptop A

#### Scenario: A 1.1.0 device saves
- **WHEN** a device still on 1.1.0 saves its data to browser sync
- **THEN** the per-device history written by 1.2.0 devices is left in place
