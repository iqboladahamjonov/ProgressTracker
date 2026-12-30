import type { Settings } from '@progress-tracker/core';

export type ViewKind = 'popup' | 'panel' | 'tab' | 'web';

/** Cross-device sync, as seen by the UI. Implemented per platform (extension: service-worker messages). */
export type SyncPhase = 'off' | 'awaiting-link' | 'needs-setup' | 'confirm-recovery' | 'locked' | 'ready';

export interface SyncStatus {
  phase: SyncPhase;
  email?: string;
  /** One-line status for the footer, e.g. "Synced across devices · 10:42". */
  text: string;
  lastSyncAt?: number | null;
  error?: string;
  busy?: boolean;
  stayUnlocked: boolean;
  /** Set when unlocked with the recovery key: the user should choose a new passphrase. */
  needsNewPassphrase?: boolean;
}

export interface SyncClient {
  getStatus(): Promise<SyncStatus>;
  subscribe(listener: (s: SyncStatus) => void): () => void;
  /** Ask for the sync permission (must run inside a click), then email a sign-in link. */
  turnOn(email: string): Promise<void>;
  /** Finish sign-in with a pasted link (email needed if the link was requested elsewhere). */
  pasteLink(link: string, email?: string): Promise<void>;
  /** First device: create keys; returns the recovery key to show once. */
  setPassphrase(passphrase: string): Promise<string>;
  /** The recovery key shown by setPassphrase/reset, while it awaits confirmation. */
  pendingRecoveryKey(): Promise<string | null>;
  confirmRecoverySaved(): Promise<void>;
  unlock(passphrase: string): Promise<void>;
  unlockWithRecoveryKey(recoveryKey: string): Promise<void>;
  changePassphrase(newPassphrase: string): Promise<void>;
  setStayUnlocked(value: boolean): Promise<void>;
  syncNow(): Promise<void>;
  cancel(): Promise<void>;
  signOut(): Promise<void>;
  /** Both secrets lost: delete cloud data and start over from this device; returns the new recovery key. */
  reset(newPassphrase: string): Promise<string>;
  deleteAccount(): Promise<void>;
}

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
  /**
   * This device's id (stored locally, never synced). Pomodoro actions record it so that only the
   * device in use rings, and focus history is kept per device. Absent: shared history only.
   */
  deviceId?: string;
  /** Optional cross-device sync (absent on platforms without it). */
  sync?: SyncClient;
}
