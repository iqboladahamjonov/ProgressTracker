## MODIFIED Requirements

### Requirement: Minimal permissions and CSP
The manifest SHALL request only `storage`, `alarms`, `notifications`, `sidePanel` and `offscreen` as required permissions, and SHALL declare its keyboard shortcuts with the `commands` manifest key. It SHALL declare `optional_host_permissions` only for the sync service endpoints (`https://firestore.googleapis.com/*`, `https://identitytoolkit.googleapis.com/*`, `https://securetoken.googleapis.com/*`), requested only when the user turns on cross-device sync, and `externally_connectable` matching only the sign-in landing page's origin. It SHALL NOT declare required `host_permissions`, load remote code, use `eval` or include analytics. The default MV3 CSP SHALL apply.

#### Scenario: Manifest audit
- **WHEN** the built manifest is inspected
- **THEN** it has no `host_permissions`, no permissions beyond the five listed, optional host permissions only for the three sync endpoints, and `externally_connectable` only for the landing-page origin

#### Scenario: Install without sync
- **WHEN** the extension is installed or updated
- **THEN** the browser shows no host-permission warning, because the sync permissions are optional

## ADDED Requirements

### Requirement: Sign-in link handoff
The extension SHALL accept `signin-link` messages from the landing page through `chrome.runtime.onMessageExternal` only when the sender's origin is the configured landing-page origin, and SHALL pass the link to the sign-in flow only if it is a valid email sign-in link for the project.

#### Scenario: Message from another site
- **WHEN** a page on any other origin tries to send a message to the extension
- **THEN** the browser blocks it, and the extension never processes it

### Requirement: Background sync job
The service worker SHALL own the sync session: it SHALL run pushes and pulls, keep the sync cursor and change queue in `chrome.storage.local`, schedule the `sync` alarm (1 minute while a view is open, 15 minutes otherwise), and apply pulled changes with a single local save so open views update through `storage.onChanged`.

#### Scenario: Service worker restarted
- **WHEN** the browser stops and later restarts the service worker
- **THEN** sync resumes from the stored cursor and queue without re-uploading unchanged data
