## 1. Spikes (before building UI)

- [ ] 1.1 Edge + Chrome: `chrome.identity.getRedirectURL()` and `launchWebAuthFlow` round trip with Google (unpacked build, the dev redirect URI registered); record the redirect URLs for the store IDs
- [ ] 1.2 Microsoft: confirm `OAuthProvider('microsoft.com').credential({ idToken, rawNonce })` works with `signInWithCredential` (web-extension build); if not, switch to the Identity Platform OIDC provider and update design.md

## 2. Provider setup (publisher, guided by SETUP.md)

- [ ] 2.1 SETUP.md section "Google and Microsoft sign-in": Google web client redirect URIs, consent screen (production, `openid email`, branding, privacy policy URL), Firebase Google provider
- [ ] 2.2 Microsoft Entra app registration (personal + work/school, Web platform redirect URIs, ID tokens enabled), client secret into Firebase's Microsoft provider; optional publisher verification
- [ ] 2.3 Record the Google client ID and Microsoft application ID in `apps/extension/src/sync/config.ts`

## 3. Extension

- [ ] 3.1 `oauth.ts`: build the authorize URLs (state, hashed nonce, `prompt=select_account`), run `launchWebAuthFlow`, parse and validate the fragment, map errors (cancelled, access_denied, admin consent)
- [ ] 3.2 Session: 'oauth' and 'link' operations → `signInWithCredential` → same continuation as email link (needs-setup / locked / ready)
- [ ] 3.3 Linking: handle `account-exists-with-different-credential` (keep the pending credential, ask for the existing method, `linkWithCredential`); list, connect and disconnect providers, never removing the last one
- [ ] 3.4 Manifest `optional_permissions: ["identity"]`; client requests it with the sync origins inside the click; sign out removes it
- [ ] 3.5 Tests for URL building, fragment parsing and validation (state mismatch, missing token, error responses)

## 4. UI

- [ ] 4.1 Sign-in screen: Google and Microsoft buttons (brand-compliant styling), "or" divider, email form
- [ ] 4.2 Linking prompt and "Connected sign-in methods" in the signed-in view
- [ ] 4.3 Help text: sign-in methods versus the sync passphrase

## 5. Docs and stores

- [ ] 5.1 PRIVACY.md: Google and Microsoft as sign-in providers (email only, no tokens kept)
- [ ] 5.2 `store/listing.md`: justification for the optional `identity` permission; description mentions the Google/Microsoft sign-in; version 1.3.0
- [ ] 5.3 README feature list

## 6. Verification

- [ ] 6.1 `pnpm test`, typecheck, lint, build, zip; manifest audit (identity only optional)
- [ ] 6.2 Live: Google in Chrome and Edge, Microsoft (personal account) in Chrome and Edge, cancel, linking an email-link account with Microsoft, connect/disconnect, sign-out removing the permissions; sync still works across all methods
