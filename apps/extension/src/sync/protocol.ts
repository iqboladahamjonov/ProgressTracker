/** Messages and status shared by views and the service worker (no Firebase imports here). */
import type { SyncPhase, SyncStatus } from '@progress-tracker/ui';

export type { SyncPhase, SyncStatus };

export type SyncRequest =
  | { target: 'sync'; op: 'status' | 'syncNow' | 'cancel' | 'signOut' | 'deleteAccount' | 'pendingRecovery' | 'confirmRecovery' }
  | { target: 'sync'; op: 'start'; email: string }
  | { target: 'sync'; op: 'link'; link: string; email?: string }
  | { target: 'sync'; op: 'setPassphrase' | 'unlock' | 'changePassphrase' | 'reset'; passphrase: string }
  | { target: 'sync'; op: 'unlockRecovery'; recoveryKey: string }
  | { target: 'sync'; op: 'stayUnlocked'; value: boolean };

export type SyncResponse = { ok: true; data?: unknown } | { ok: false; error: string };

export const SYNC_ORIGINS = [
  'https://firestore.googleapis.com/*',
  'https://identitytoolkit.googleapis.com/*',
  'https://securetoken.googleapis.com/*',
];

