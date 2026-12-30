## MODIFIED Requirements

### Requirement: Minimal permissions and CSP
The manifest SHALL request only `storage`, `alarms`, `notifications`, `sidePanel` and `offscreen` as required permissions, and SHALL declare its keyboard shortcuts with the `commands` manifest key. It SHALL declare `optional_permissions` only for `identity`, and `optional_host_permissions` only for the sync service endpoints (`https://firestore.googleapis.com/*`, `https://identitytoolkit.googleapis.com/*`, `https://securetoken.googleapis.com/*`), both requested only when the user starts cross-device sign-in, and `externally_connectable` matching only the sign-in landing page's origin. It SHALL NOT declare required `host_permissions`, load remote code, use `eval` or include analytics. The default MV3 CSP SHALL apply.

#### Scenario: Manifest audit
- **WHEN** the built manifest is inspected
- **THEN** it has no `host_permissions`, no permissions beyond the five listed, `identity` only as an optional permission, optional host permissions only for the three sync endpoints, and `externally_connectable` only for the landing-page origin

#### Scenario: Install without sync
- **WHEN** the extension is installed or updated
- **THEN** the browser shows no new permission warning, because the sync and identity permissions are optional
