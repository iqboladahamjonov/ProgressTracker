## MODIFIED Requirements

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

### Requirement: Settings, Help and Tips
The header SHALL provide Settings (theme light/dark/system, notifications on/off, export/import), Help (how each bar type works, including both timer modes) and Tips, both as static in-app pages. There SHALL be no first-run onboarding flow. The footer SHALL NOT link to or name the upstream project. Help → About SHALL credit it as the project Progress Tracker started from ("a rebuild of progress-timer by Peter Organisciak, which is no longer maintained", MIT License, linked). The original copyright notice SHALL remain in `LICENSE`.

#### Scenario: Theme switch
- **WHEN** the user picks Dark theme
- **THEN** every view uses dark colours and the choice is persisted

#### Scenario: Credit only in About
- **WHEN** the user views the footer and then Help → About
- **THEN** the footer has no upstream credit, and About names progress-timer by Peter Organisciak as the no-longer-maintained project it started from, with a link
