## MODIFIED Requirements

### Requirement: Listing and privacy documents
The repository SHALL contain:
- `store/listing.md`: name "Progress Tracker", short description of 132 characters or fewer, long description, category, single-purpose statement, a justification for each permission (including the optional `identity` permission and the optional sync host permissions), data disclosures for the optional sync (email address for sign-in; encrypted user content), and 1280×800 screenshot instructions
- `PRIVACY.md`: without sync, all data stays in the browser's storage on the user's devices; with the optional cross-device sync, only the account email, encrypted records the developer can't read, and timestamps are stored with Google Firebase in the EU; when Google or Microsoft sign-in is used, only the email address is requested from that provider and no provider tokens are kept; nothing is sold or used for advertising or analytics; how to delete the cloud data and account
- `LICENSE`: MIT, with the original author's attribution retained

#### Scenario: Permission justification coverage
- **WHEN** `store/listing.md` is reviewed
- **THEN** every permission, optional permission and optional host permission in the manifest has a matching justification

#### Scenario: Privacy policy matches behaviour
- **WHEN** PRIVACY.md is compared with the sync implementation
- **THEN** every piece of data sent to the backend or requested from a sign-in provider is listed, and the deletion steps match the "Delete cloud data and account" feature
