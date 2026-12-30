## MODIFIED Requirements

### Requirement: Opt-in sync
Cross-device sync SHALL be off by default. Settings SHALL offer "Sync across devices" with a short explanation of what is uploaded (encrypted data, the account email, timestamps). Starting any sign-in method SHALL first request the sync host permissions, and for Google or Microsoft sign-in also the optional `identity` permission, inside the user's click; if the user declines, sync SHALL stay off and nothing SHALL be sent.

#### Scenario: Never enabled
- **WHEN** a user installs the extension and never turns sync on
- **THEN** the extension makes no network requests and requests no host or `identity` permissions

#### Scenario: Permission declined
- **WHEN** the user clicks a sign-in option and declines the browser's permission prompt
- **THEN** sync stays off and Settings explains that the permission is required

### Requirement: Email-link sign-in
Email-link sign-in SHALL remain available alongside Google and Microsoft sign-in. The user SHALL be able to sign in by entering an email address and opening the sign-in link sent to it. The link's landing page SHALL hand the link to the extension automatically when it is open in the same browser, and SHALL otherwise offer "Copy sign-in link" so the user can paste it into the extension. The extension SHALL accept only valid sign-in links for its own Firebase project, and SHALL tell the user to check the spam folder while waiting for the email.

#### Scenario: Same browser
- **WHEN** the user requests a link in Chrome and clicks it in Chrome
- **THEN** the landing page passes the link to the extension, the extension is signed in, and the landing page says it can be closed

#### Scenario: Different browser or device
- **WHEN** the user requests a link in Edge but opens the email on a phone
- **THEN** the landing page shows "Copy sign-in link", and pasting it into the Edge extension completes sign-in after confirming the email address

#### Scenario: Invalid link
- **WHEN** a pasted text is not a valid sign-in link for the project or has expired
- **THEN** sign-in fails with a clear message and no account state changes

## ADDED Requirements

### Requirement: Google and Microsoft sign-in
Settings SHALL offer "Continue with Google" and "Continue with Microsoft". Each SHALL open the provider's sign-in page in a browser-managed window (`chrome.identity.launchWebAuthFlow`), request only the `openid` and `email` scopes, verify the returned state and nonce, and sign in to the sync service with the returned ID token. Microsoft sign-in SHALL accept personal and work or school accounts. No provider access or refresh tokens SHALL be stored. After sign-in, setup or unlocking SHALL continue exactly as after email-link sign-in.

#### Scenario: Google in Chrome
- **WHEN** a new user clicks "Continue with Google" in Chrome and chooses an account
- **THEN** the window closes, the extension is signed in with that account's email, and the user is asked to choose a sync passphrase

#### Scenario: Microsoft in Edge
- **WHEN** a user who already set up sync clicks "Continue with Microsoft" in Edge with the same email
- **THEN** the extension is signed in to the same account and asks for the existing sync passphrase

#### Scenario: Cancelled
- **WHEN** the user closes the provider window without signing in
- **THEN** Settings shows "Sign-in was cancelled" and nothing changes

#### Scenario: Organisation blocks the app
- **WHEN** a work account's administrator has not allowed the app
- **THEN** Settings explains that the organisation must allow it and suggests another sign-in method

### Requirement: One account per email and linking
Signing in with any method for the same email address SHALL lead to the same account and data. When the email already belongs to an account using another method and the sync service doesn't link them automatically, the extension SHALL ask the user to sign in once with the existing method and then link the new method to the same account.

#### Scenario: Link Microsoft to an email-link account
- **WHEN** an account was created with an email link and the user clicks "Continue with Microsoft" with the same address
- **THEN** the extension asks the user to sign in with the email link first, then links Microsoft, and both methods afterwards open the same account

### Requirement: Connected sign-in methods
When signed in, Settings SHALL list the connected sign-in methods (Email link, Google, Microsoft), and SHALL let the user connect another method or disconnect one. The last remaining method SHALL NOT be removable.

#### Scenario: Disconnect
- **WHEN** an account has Google and Email link connected and the user disconnects Google
- **THEN** Google can no longer open the account and Email link still can

#### Scenario: Last method
- **WHEN** only one method is connected
- **THEN** its Disconnect control is disabled with an explanation
