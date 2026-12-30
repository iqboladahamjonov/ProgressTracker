## MODIFIED Requirements

### Requirement: Upload package
`pnpm zip` SHALL produce a versioned zip of `apps/extension/dist` containing no source maps, tests or development files, ready to upload to the Chrome Web Store and Microsoft Edge Add-ons. The package SHALL include the repository's `LICENSE` file, which keeps the original author's copyright notice.

#### Scenario: Zip contents
- **WHEN** `pnpm zip` runs after `pnpm build`
- **THEN** a file `progress-tracker-<version>.zip` exists with `manifest.json` and `LICENSE` at its root
