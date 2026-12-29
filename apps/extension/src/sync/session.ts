/**
 * Cross-device sync session. Runs in the service worker only: it owns the Firebase session, the
 * data key and the sync state. Views talk to it through runtime messages (see protocol below) and
 * read the status from chrome.storage.local["syncStatus"].
 */
import {
  changePassphrase,
  createAccountKeys,
  fromBase64,
  importDataKey,
  newSyncState,
  planPush,
  syncOnce,
  toBase64,
  unlockWithPassphrase,
  unlockWithRecoveryKey,
  verifyKeyCheck,
  WrongKeyError,
  type AccountKeys,
  type SyncKeys,
  type SyncState,
} from '@progress-tracker/core';
import type { ChromeStorageAdapter } from '../chromeStorage';
import { SYNC_ORIGINS, type SyncPhase, type SyncRequest, type SyncResponse, type SyncStatus } from './protocol';
import { SIGNIN_LANDING_ORIGIN } from './config';
import {
  completeLink,
  currentUser,
  deleteAuthUser,
  FirebaseBackend,
  isValidLink,
  sendLink,
  signOutUser,
} from './firebaseBackend';

interface SyncConfig {
  phase: SyncPhase;
  uid?: string;
  email?: string;
  pendingEmail?: string;
  stayUnlocked: boolean;
  needsNewPassphrase?: boolean;
  state: SyncState;
}

interface Pending {
  account: AccountKeys;
  raw: string;
  recoveryKey: string;
}

const CFG = 'sync:cfg';
const KEY = 'sync:key';
const PENDING = 'sync:pending';
const STATUS = 'syncStatus';
const ALARM = 'sync';
const PUSH_DELAY_MS = 2000;

const defaultCfg = (): SyncConfig => ({ phase: 'off', stayUnlocked: true, state: newSyncState() });

export class SyncSession {
  private chain: Promise<unknown> = Promise.resolve();
  private pushTimer: ReturnType<typeof setTimeout> | undefined;
  private views = 0;
  private lastError: string | undefined;
  private busy = false;

  constructor(private readonly adapter: ChromeStorageAdapter) {}

  /* ------------------------------------------------------------ state */

  private async cfg(): Promise<SyncConfig> {
    const v = (await chrome.storage.local.get(CFG))[CFG] as SyncConfig | undefined;
    return v ? { ...defaultCfg(), ...v } : defaultCfg();
  }
  private async saveCfg(c: SyncConfig) {
    await chrome.storage.local.set({ [CFG]: c });
    await this.publish(c);
  }

  private async keys(c: SyncConfig): Promise<SyncKeys | null> {
    const s = (await chrome.storage.session.get(KEY))[KEY] as string | undefined;
    const raw = s ?? (c.stayUnlocked ? ((await chrome.storage.local.get(KEY))[KEY] as string | undefined) : undefined);
    if (!raw) return null;
    if (!s) await chrome.storage.session.set({ [KEY]: raw });
    return importDataKey(fromBase64(raw));
  }
  private async setKeys(c: SyncConfig, keys: SyncKeys) {
    const raw = toBase64(keys.raw);
    await chrome.storage.session.set({ [KEY]: raw });
    if (c.stayUnlocked) await chrome.storage.local.set({ [KEY]: raw });
    else await chrome.storage.local.remove(KEY);
  }
  private async clearKeys() {
    await chrome.storage.session.remove([KEY, PENDING]);
    await chrome.storage.local.remove(KEY);
  }

  private statusText(c: SyncConfig): string {
    if (this.busy) return 'Syncing…';
    switch (c.phase) {
      case 'off':
        return this.adapter.status();
      case 'awaiting-link':
        return 'Sync: check your email for the sign-in link';
      case 'needs-setup':
      case 'confirm-recovery':
        return 'Sync: finish setup in Settings';
      case 'locked':
        return 'Locked — enter passphrase';
      case 'ready':
        if (this.lastError) return this.lastError;
        return c.state.lastSyncAt
          ? `Synced across devices · ${new Date(c.state.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          : 'Synced across devices';
    }
  }

  private async publish(c?: SyncConfig) {
    const cfg = c ?? (await this.cfg());
    const status: SyncStatus = {
      phase: cfg.phase,
      email: cfg.email ?? cfg.pendingEmail,
      text: this.statusText(cfg),
      lastSyncAt: cfg.state.lastSyncAt,
      error: this.lastError,
      busy: this.busy,
      stayUnlocked: cfg.stayUnlocked,
      needsNewPassphrase: cfg.needsNewPassphrase,
    };
    await chrome.storage.local.set({ [STATUS]: status });
    return status;
  }

  /** Run tasks one at a time (sync rounds and commands never overlap). */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /* ----------------------------------------------------------- syncing */

  async scheduleAlarm() {
    const c = await this.cfg();
    if (c.phase !== 'ready') {
      await chrome.alarms.clear(ALARM);
      return;
    }
    const period = this.views > 0 ? 1 : 15;
    const a = await chrome.alarms.get(ALARM);
    if (!a || a.periodInMinutes !== period) await chrome.alarms.create(ALARM, { periodInMinutes: period, delayInMinutes: period });
  }

  /** One sync round (pull, merge, push). Safe to call any time; does nothing unless ready. */
  syncNow(): Promise<void> {
    return this.serial(() => this.round());
  }

  private async round() {
    const c = await this.cfg();
    if (c.phase !== 'ready' || !c.uid) return;
    const user = await currentUser();
    if (!user || user.uid !== c.uid) {
      this.lastError = undefined;
      await this.saveCfg({ ...defaultCfg(), stayUnlocked: c.stayUnlocked });
      await this.clearKeys();
      return;
    }
    const keys = await this.keys(c);
    if (!keys) {
      await this.saveCfg({ ...c, phase: 'locked' });
      return;
    }
    const backend = new FirebaseBackend(c.uid);
    this.busy = true;
    await this.publish(c);
    try {
      const doc = await this.adapter.load();
      const r = await syncOnce(doc, c.state, keys, backend);
      if (r.errors > 0) {
        // Records we can't read: was sync reset on another device with a new data key?
        const account = await backend.getAccount();
        if (!account || !(await verifyKeyCheck(keys, account.keyCheck))) {
          await this.clearKeys();
          this.lastError = undefined;
          this.busy = false;
          await this.saveCfg({ ...c, phase: account ? 'locked' : 'needs-setup', state: { ...newSyncState(), deviceId: c.state.deviceId } });
          return;
        }
      }
      if (r.changed) await this.adapter.save(r.doc);
      this.lastError = r.errors ? `Sync problem — ${r.errors} record(s) could not be read` : undefined;
      this.busy = false;
      await this.saveCfg({ ...c, state: r.state });
    } catch (e) {
      this.busy = false;
      this.lastError = navigator.onLine === false || /network|unavailable|fetch/i.test(String(e)) ? 'Offline — will retry' : `Sync problem — ${message(e)}`;
      await this.publish(c);
    }
  }

  /** Called on every local storage change: push soon if there is something to push. */
  onLocalChange(changedKeys: string[], area: string) {
    const relevant =
      (area === 'sync' && changedKeys.some((k) => k === 'meta' || k.startsWith('bar:') || k.startsWith('log:'))) ||
      (area === 'local' && changedKeys.includes('doc'));
    if (!relevant) return;
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      void this.serial(async () => {
        const c = await this.cfg();
        if (c.phase !== 'ready') return;
        const doc = await this.adapter.load();
        if (planPush(doc, c.state, Date.now()).length) await this.round();
      });
    }, PUSH_DELAY_MS);
  }

  viewOpened() {
    this.views++;
    void this.scheduleAlarm();
    void this.syncNow();
  }
  viewClosed() {
    this.views = Math.max(0, this.views - 1);
    void this.scheduleAlarm();
  }

  async onStartup() {
    const c = await this.cfg();
    if (c.phase === 'ready' && !(await this.keys(c))) await this.saveCfg({ ...c, phase: 'locked' });
    else await this.publish(c);
    await this.scheduleAlarm();
    void this.syncNow();
  }

  /* ---------------------------------------------------------- commands */

  /** Sign-in link from the landing page (externally_connectable) or pasted into the UI. */
  async finishSignIn(link: string, email?: string): Promise<void> {
    return this.serial(async () => {
      const c = await this.cfg();
      if (!isValidLink(link)) throw new Error('That is not a valid Progress Tracker sign-in link, or it has expired.');
      const addr = (email ?? c.pendingEmail ?? '').trim();
      if (!addr) throw new Error('Enter the email address the link was sent to, then paste the link again.');
      const user = await completeLink(addr, link);
      const backend = new FirebaseBackend(user.uid);
      const account = await backend.getAccount();
      const next: SyncConfig = { ...c, uid: user.uid, email: user.email ?? addr, pendingEmail: undefined, state: newSyncState() };
      if (!account) {
        await this.saveCfg({ ...next, phase: 'needs-setup' });
        return;
      }
      const keys = await this.keys(next);
      const ok = keys ? await verifyKeyCheck(keys, account.keyCheck) : false;
      await this.saveCfg({ ...next, phase: ok ? 'ready' : 'locked' });
      if (ok) await this.scheduleAlarm();
    }).then(() => this.syncNow());
  }

  /** Message API for views. */
  async handle(req: SyncRequest): Promise<SyncResponse> {
    try {
      const data = await this.dispatch(req);
      return { ok: true, data };
    } catch (e) {
      return { ok: false, error: message(e) };
    }
  }

  private async dispatch(req: SyncRequest): Promise<unknown> {
    switch (req.op) {
      case 'status':
        return this.publish();
      case 'syncNow':
        await this.syncNow();
        return this.publish();
      case 'start':
        return this.serial(async () => {
          const email = req.email.trim();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
          await sendLink(email, chrome.runtime.id);
          await this.saveCfg({ ...(await this.cfg()), phase: 'awaiting-link', pendingEmail: email });
        });
      case 'link':
        return this.finishSignIn(req.link, req.email);
      case 'cancel':
        return this.serial(async () => {
          const c = await this.cfg();
          if (c.phase === 'awaiting-link') await this.saveCfg({ ...c, phase: 'off', pendingEmail: undefined });
        });
      case 'setPassphrase':
        return this.serial(async () => this.createKeys(req.passphrase));
      case 'pendingRecovery': {
        const p = (await chrome.storage.session.get(PENDING))[PENDING] as Pending | undefined;
        return p?.recoveryKey ?? null;
      }
      case 'confirmRecovery':
        return this.serial(async () => {
          const c = await this.cfg();
          const p = (await chrome.storage.session.get(PENDING))[PENDING] as Pending | undefined;
          if (!p || !c.uid) throw new Error('Setup expired. Choose your passphrase again.');
          const backend = new FirebaseBackend(c.uid);
          if (await backend.getAccount()) throw new Error('Sync was already set up from another device. Unlock with that passphrase instead.');
          await backend.putAccount(p.account);
          await this.setKeys(c, await importDataKey(fromBase64(p.raw)));
          await chrome.storage.session.remove(PENDING);
          await this.saveCfg({ ...c, phase: 'ready', state: { ...newSyncState(), deviceId: c.state.deviceId } });
          await this.scheduleAlarm();
        }).then(() => this.syncNow());
      case 'unlock':
      case 'unlockRecovery':
        return this.serial(async () => {
          const c = await this.cfg();
          if (!c.uid) throw new Error('Sign in first.');
          const account = await new FirebaseBackend(c.uid).getAccount();
          if (!account) {
            await this.saveCfg({ ...c, phase: 'needs-setup' });
            throw new Error('Sync isn’t set up for this account yet. Choose a passphrase to start.');
          }
          const keys = req.op === 'unlock' ? await unlockWithPassphrase(account, req.passphrase) : await unlockWithRecoveryKey(account, (req as { recoveryKey: string }).recoveryKey);
          await this.setKeys(c, keys);
          await this.saveCfg({ ...c, phase: 'ready', needsNewPassphrase: req.op === 'unlockRecovery' });
          await this.scheduleAlarm();
        }).then(() => this.syncNow());
      case 'changePassphrase':
        return this.serial(async () => {
          const c = await this.cfg();
          const keys = await this.keys(c);
          if (!c.uid || !keys) throw new Error('Unlock sync first.');
          const backend = new FirebaseBackend(c.uid);
          const account = await backend.getAccount();
          if (!account) throw new Error('Sync isn’t set up for this account.');
          await backend.putAccount(await changePassphrase(account, keys, req.passphrase));
          await this.saveCfg({ ...c, needsNewPassphrase: false });
        });
      case 'stayUnlocked':
        return this.serial(async () => {
          const c = { ...(await this.cfg()), stayUnlocked: req.value };
          const keys = await this.keys({ ...c, stayUnlocked: true });
          if (keys) await this.setKeys(c, keys);
          await this.saveCfg(c);
        });
      case 'reset':
        return this.serial(async () => {
          const c = await this.cfg();
          if (!c.uid) throw new Error('Sign in first.');
          await new FirebaseBackend(c.uid).deleteAll();
          await this.clearKeys();
          await this.saveCfg({ ...c, phase: 'needs-setup', state: { ...newSyncState(), deviceId: c.state.deviceId } });
          return this.createKeys(req.passphrase);
        });
      case 'signOut':
        return this.serial(() => this.signOut());
      case 'deleteAccount':
        return this.serial(async () => {
          const c = await this.cfg();
          if (!c.uid) throw new Error('Sign in first.');
          await new FirebaseBackend(c.uid).deleteAll();
          try {
            await deleteAuthUser();
          } catch (e) {
            if (/requires-recent-login/.test(String(e))) {
              await this.signOut();
              throw new Error('Your cloud data was deleted. To also delete the sign-in account, sign in again with a new link and choose Delete once more.');
            }
            throw e;
          }
          await this.signOut();
        });
    }
  }

  private async createKeys(passphrase: string): Promise<string> {
    const c = await this.cfg();
    if (!c.uid) throw new Error('Sign in first.');
    const created = await createAccountKeys(passphrase);
    const pending: Pending = { account: created.account, raw: toBase64(created.keys.raw), recoveryKey: created.recoveryKey };
    await chrome.storage.session.set({ [PENDING]: pending });
    await this.saveCfg({ ...c, phase: 'confirm-recovery' });
    return created.recoveryKey;
  }

  private async signOut() {
    const c = await this.cfg();
    await signOutUser().catch(() => undefined);
    await this.clearKeys();
    this.lastError = undefined;
    await this.saveCfg({ ...defaultCfg(), stayUnlocked: c.stayUnlocked });
    await chrome.alarms.clear(ALARM);
    await chrome.permissions.remove({ origins: SYNC_ORIGINS }).catch(() => undefined);
  }

  /** Validate the sender of an external message (the sign-in landing page only). */
  static isTrustedSender(sender: chrome.runtime.MessageSender): boolean {
    const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : '');
    return origin === SIGNIN_LANDING_ORIGIN;
  }
}

function message(e: unknown): string {
  if (e instanceof WrongKeyError) return e.message;
  const code = (e as { code?: string })?.code;
  const map: Record<string, string> = {
    'auth/invalid-action-code': 'This sign-in link has expired or was already used. Request a new one.',
    'auth/expired-action-code': 'This sign-in link has expired. Request a new one.',
    'auth/invalid-email': 'That email address doesn’t match the one the link was sent to.',
    'auth/network-request-failed': 'No connection to the sync service. Check your internet connection.',
    'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
    'auth/quota-exceeded': 'The daily sign-in email limit was reached. Try again tomorrow.',
    'permission-denied': 'The sync service refused access (are you signed in?).',
    unavailable: 'Offline — will retry',
  };
  if (code && map[code]) return map[code]!;
  return e instanceof Error ? e.message : String(e);
}
