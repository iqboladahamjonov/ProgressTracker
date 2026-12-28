# Progress Tracker — mobile (planned)

Not built yet. Planned shell: **Capacitor** wrapping `packages/ui` + `packages/core`.

- Storage adapter: implement `StorageAdapter` (from `@progress-tracker/core`) on `@capacitor/preferences`.
- Alerts: `@capacitor/local-notifications`, scheduled at `projectedEnd()` for each running bar.
- Platforms: `npx cap add android` / `npx cap add ios`.
- The planner and Pomodoro state machine in `packages/core` drive one local notification per phase end.
