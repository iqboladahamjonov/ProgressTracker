# Progress Tracker — desktop (planned)

Not built yet. Planned shell: **Tauri v2** wrapping `packages/ui` + `packages/core`.

- Storage adapter: implement `StorageAdapter` on the Tauri store plugin (a JSON file in the app data dir).
- Tray / menu-bar countdown for the running timer, notifications via the Tauri notification plugin.
- Build: `cargo tauri build` (needs Rust toolchain).
- Release builds are code-signed (macOS notarized), so they install without security warnings.
