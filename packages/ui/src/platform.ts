import type { Settings } from '@progress-tracker/core';

export type ViewKind = 'popup' | 'panel' | 'tab' | 'web';

/** Host capabilities supplied by each shell (extension, Capacitor, Tauri, web). */
export interface Platform {
  view: ViewKind;
  /** Open the full-page view (extension: new tab). */
  openTab?: () => void;
  /** Open the side panel (extension popup only; must run inside the click handler). */
  openSidePanel?: () => void;
  /** Whether the "Toolbar click opens" setting applies on this platform. */
  supportsToolbarSetting?: boolean;
  /** Called after settings are saved, e.g. to update toolbar behaviour immediately. */
  applySettings?: (settings: Settings) => void;
  /** Resolve a packaged asset path (e.g. "sounds/x.mp3") to a URL. */
  assetUrl?: (path: string) => string;
  /** Keyboard shortcuts currently bound to the app's commands, if the platform has any. */
  getShortcuts?: () => Promise<Array<{ name: string; description: string; shortcut: string }>>;
  /** Open the platform's shortcut settings (extension: chrome://extensions/shortcuts). */
  openShortcuts?: () => void;
}
