import type { SyncClient, SyncStatus } from '@progress-tracker/ui';
import { SYNC_ORIGINS, type SyncRequest, type SyncResponse } from './protocol';

const STATUS = 'syncStatus';
const OFF: SyncStatus = { phase: 'off', text: 'Synced with your browser', stayUnlocked: true };

type Op = SyncRequest extends infer R ? (R extends { op: infer O } ? O : never) : never;

async function call<T = unknown>(op: Op, args: Record<string, unknown> = {}): Promise<T> {
  const res = (await chrome.runtime.sendMessage({ target: 'sync', op, ...args })) as SyncResponse | undefined;
  if (!res) throw new Error('The extension background is not responding. Try again.');
  if (!res.ok) throw new Error(res.error);
  return res.data as T;
}

/** View-side client: commands go to the service worker; status comes from storage.local. */
export function createSyncClient(): SyncClient {
  // Keep a port open so the service worker syncs every minute while this view is visible.
  chrome.runtime.connect({ name: 'view' });

  return {
    async getStatus() {
      return ((await chrome.storage.local.get(STATUS))[STATUS] as SyncStatus | undefined) ?? OFF;
    },
    subscribe(listener) {
      const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
        if (area === 'local' && STATUS in changes) listener((changes[STATUS]!.newValue as SyncStatus | undefined) ?? OFF);
      };
      chrome.storage.onChanged.addListener(onChanged);
      return () => chrome.storage.onChanged.removeListener(onChanged);
    },
    async turnOn(email) {
      // Must be the first await inside the click handler (needs the user gesture).
      const granted = await chrome.permissions.request({ origins: SYNC_ORIGINS });
      if (!granted) throw new Error('Sync needs permission to reach the sync service. Nothing was sent.');
      await call('start', { email });
    },
    pasteLink: (link, email) => call('link', { link: link.trim(), email }),
    setPassphrase: (passphrase) => call<string>('setPassphrase', { passphrase }),
    pendingRecoveryKey: () => call<string | null>('pendingRecovery'),
    confirmRecoverySaved: () => call('confirmRecovery'),
    unlock: (passphrase) => call('unlock', { passphrase }),
    unlockWithRecoveryKey: (recoveryKey) => call('unlockRecovery', { recoveryKey }),
    changePassphrase: (passphrase) => call('changePassphrase', { passphrase }),
    setStayUnlocked: (value) => call('stayUnlocked', { value }),
    syncNow: () => call('syncNow'),
    cancel: () => call('cancel'),
    signOut: () => call('signOut'),
    reset: (passphrase) => call<string>('reset', { passphrase }),
    deleteAccount: () => call('deleteAccount'),
  };
}
