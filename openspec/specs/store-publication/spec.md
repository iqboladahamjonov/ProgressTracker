# store-publication Specification

## Purpose
Defines what is needed to publish Progress Tracker on the Chrome Web Store under the prod-apps publisher: original icons, the upload zip, listing and privacy documents, and the rule that publishing is always a manual, user-approved step.
## Requirements
### Requirement: Original icon set
The manifest `name` SHALL be "Progress Tracker". The project SHALL include original icons at 16, 32, 48 and 128 px, not derived from the 2014 logo, referenced by the manifest.

#### Scenario: Manifest icons resolve
- **WHEN** the extension is built
- **THEN** every icon path in the manifest exists in `dist` at the declared size

### Requirement: Upload package
`pnpm zip` SHALL produce a versioned zip of `apps/extension/dist` containing no source maps, tests or development files, ready to upload to the Chrome Web Store.

#### Scenario: Zip contents
- **WHEN** `pnpm zip` runs after `pnpm build`
- **THEN** a file `progress-tracker-<version>.zip` exists with `manifest.json` at its root

### Requirement: Listing and privacy documents
The repository SHALL contain:
- `store/listing.md`: name "Progress Tracker", short description of 132 characters or fewer, long description, category, single-purpose statement, a justification for each permission, and 1280×800 screenshot instructions
- `PRIVACY.md`: all data stays in chrome.storage on the user's devices; nothing is collected, sold or transmitted
- `LICENSE`: MIT, with the original author's attribution retained

#### Scenario: Permission justification coverage
- **WHEN** `store/listing.md` is reviewed
- **THEN** every permission in the manifest has a matching justification

### Requirement: Publishing is user-approved
No automated task SHALL publish to any store. The README SHALL document the manual steps: sign in to the existing "prod-apps" developer account, upload zip, privacy tab, review. The listing SHALL be published as "Progress Tracker" under the existing publisher "prod-apps". Account credentials and the account email SHALL NOT be committed to the repository.

#### Scenario: Release checklist
- **WHEN** the README release checklist is followed
- **THEN** it names the publisher "prod-apps", says that registration is already done, and lists the remaining manual steps (upload zip, privacy tab, permission justifications, submit for review)

