/**
 * Cross-device sync engine (platform-independent).
 *
 * The local Doc stays the source of truth. It is split into named records:
 *   "bar:<key>"   one per bar                  — newest updatedAt wins; deletion markers win over older copies
 *   "log:<key>"   one per Pomodoro history     — merged day by day (larger totals kept)
 *   "settings"    theme + notifications only   — newest wins (toolbar-click choice stays per browser)
 * Each record is encrypted on the device; the backend sees only an opaque ID, ciphertext,
 * a deleted flag, timestamps and a random device ID.
 */
import {
  generateDataKey,
  makeKeyCheck,
  open,
  randomBytes,
  formatRecoveryKey,
  recordId,
  seal,
  unwrapWithPassphrase,
  unwrapWithRecoveryKey,
  verifyKeyCheck,
  wrapWithPassphrase,
  wrapWithRecoveryKey,
  WrongKeyError,
  DecryptError,
  PBKDF2_ITERATIONS,
  type Sealed,
  type SyncKeys,
  type WrappedKey,
} from './crypto';
import { dropFocusLog, mergeFocusLogs } from './pomodoro';
import { normalizeOrder } from './reducers';
import { migrate } from './schema';
import { mergeTombstones } from './storage';
import type { Bar, DayEntry, Doc, Settings } from './types';

/* ------------------------------------------------------------- backend */

export interface RemoteRecord {
  rid: string;
  iv: string;
  ct: string;
  deleted: boolean;
  /** Client time of the change (used for newest-wins). */
  updatedAt: number;
  deviceId: string;
  /** Server time of the write; set by the backend. */
  serverAt?: number;
}

export interface PullPage {
  records: RemoteRecord[];
  /** Opaque position after the last record of this page (pass to the next pull). */
  cursor: string;
  hasMore: boolean;
}

export interface AccountKeys {
  passphrase: WrappedKey;
  recovery: WrappedKey;
  keyCheck: Sealed;
  createdAt: number;
}

/** What a sync backend (Firebase, a test double, …) must provide for the signed-in user. */
export interface SyncBackend {
  uid(): string;
  getAccount(): Promise<AccountKeys | null>;
  putAccount(account: AccountKeys): Promise<void>;
  /** Records written after `cursor` ('' = from the beginning), oldest first, in a stable total order. */
  pull(cursor: string, limit: number): Promise<PullPage>;
  push(records: RemoteRecord[]): Promise<void>;
  /** Delete every record and the account keys. */
  deleteAll(): Promise<void>;
}

/* --------------------------------------------------------------- state */

export interface SyncState {
  deviceId: string;
  /** Opaque backend position of the last pulled record ('' = nothing pulled yet). */
  cursor: string;
  /** Hash of each record as last pushed or applied, to detect local changes. */
  pushed: Record<string, string>;
  /** updatedAt of the settings currently applied. */
  settingsAt: number;
  lastSyncAt: number | null;
}

export function newSyncState(): SyncState {
  const id = Array.from(randomBytes(8), (b) => b.toString(16).padStart(2, '0')).join('');
  return { deviceId: id, cursor: '', pushed: {}, settingsAt: 0, lastSyncAt: null };
}

/* -------------------------------------------------------------- records */

export type SyncedSettings = Pick<Settings, 'theme' | 'notifications'>;
type Payload =
  | { name: string; kind: 'bar'; value: Bar | null }
  | { name: string; kind: 'log'; value: Record<string, DayEntry> | null }
  /** 1.2: one device's history for one bar, named `dlog:<barKey>:<deviceId>`. 1.1.0 ignores this kind. */
  | { name: string; kind: 'dlog'; value: Record<string, DayEntry> | null }
  | { name: 'settings'; kind: 'settings'; value: SyncedSettings };

export interface LocalRecord {
  name: string;
  payload: Payload;
  deleted: boolean;
  updatedAt: number;
  hash: string;
}

/** Stable JSON (sorted keys) so equal values hash equally. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}
/** FNV-1a 64-bit (as hex) — change detection only, not security. */
export function hashValue(v: unknown): string {
  let h = 0xcbf29ce484222325n;
  for (const ch of stable(v)) {
    h ^= BigInt(ch.codePointAt(0)!);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16);
}

/** Split a Doc into named records (live bars, logs, settings, and deletion markers). */
export function docToRecords(doc: Doc, now: number): LocalRecord[] {
  const out: LocalRecord[] = [];
  const add = (payload: Payload, deleted: boolean, updatedAt: number) =>
    out.push({ name: payload.name, payload, deleted, updatedAt, hash: hashValue({ d: deleted, v: payload.value }) });
  for (const bar of doc.bars) add({ name: `bar:${bar.key}`, kind: 'bar', value: bar }, false, bar.updatedAt);
  for (const [key, days] of Object.entries(doc.focusLog)) {
    if (Object.keys(days).length) add({ name: `log:${key}`, kind: 'log', value: days }, false, now);
  }
  for (const [dev, log] of Object.entries(doc.deviceLogs)) {
    for (const [key, days] of Object.entries(log)) {
      if (Object.keys(days).length) add({ name: dlogName(key, dev), kind: 'dlog', value: days }, false, now);
    }
  }
  for (const [key, at] of Object.entries(doc.tombstones)) {
    add({ name: `bar:${key}`, kind: 'bar', value: null }, true, at);
    add({ name: `log:${key}`, kind: 'log', value: null }, true, at);
  }
  add({ name: 'settings', kind: 'settings', value: { theme: doc.settings.theme, notifications: doc.settings.notifications } }, false, now);
  return out;
}

export const dlogName = (barKey: string, dev: string) => `dlog:${barKey}:${dev}`;
/** Split `dlog:<barKey>:<deviceId>` (device ids contain no colon; bar keys might). */
export function parseDlogName(name: string): { barKey: string; dev: string } | null {
  const body = name.slice(5);
  const i = body.lastIndexOf(':');
  return name.startsWith('dlog:') && i > 0 && i < body.length - 1 ? { barKey: body.slice(0, i), dev: body.slice(i + 1) } : null;
}

/** Records whose content changed since they were last pushed or applied. */
export function planPush(doc: Doc, state: SyncState, now: number): LocalRecord[] {
  const out = docToRecords(doc, now);
  // Device histories of deleted bars: delete every one this device has pushed or applied.
  const names = new Set(out.map((r) => r.name));
  for (const name of Object.keys(state.pushed)) {
    const p = parseDlogName(name);
    if (!p || names.has(name) || !(p.barKey in doc.tombstones)) continue;
    const at = doc.tombstones[p.barKey]!;
    out.push({ name, payload: { name, kind: 'dlog', value: null }, deleted: true, updatedAt: at, hash: hashValue({ d: true, v: null }) });
  }
  return out.filter((r) => state.pushed[r.name] !== r.hash);
}

export interface Incoming {
  payload: Payload;
  deleted: boolean;
  updatedAt: number;
  deviceId: string;
}

/** Merge pulled records into the local Doc. Pure; returns the new doc and settings time. */
export function applyPull(doc: Doc, state: SyncState, incoming: Incoming[], now: number): { doc: Doc; settingsAt: number } {
  const bars = new Map(doc.bars.map((b) => [b.key, b]));
  let tombstones = { ...doc.tombstones };
  let focusLog = { ...doc.focusLog };
  let deviceLogs = { ...doc.deviceLogs };
  let settings = doc.settings;
  let settingsAt = state.settingsAt;

  for (const r of incoming) {
    const p = r.payload;
    if (p.kind === 'bar') {
      const key = p.name.slice(4);
      const local = bars.get(key);
      if (r.deleted) {
        if (local && local.updatedAt > r.updatedAt) continue; // edited after the deletion: keep
        bars.delete(key);
        tombstones = mergeTombstones(tombstones, { [key]: r.updatedAt }, now);
        ({ focusLog, deviceLogs } = dropFocusLog({ ...doc, focusLog, deviceLogs }, key));
        continue;
      }
      if ((tombstones[key] ?? -1) >= r.updatedAt) continue; // deleted here after that edit
      const newer = !local || r.updatedAt > local.updatedAt || (r.updatedAt === local.updatedAt && r.deviceId > state.deviceId);
      if (!newer || !p.value) continue;
      const clean = migrate({ schemaVersion: 3, bars: [p.value] }, now).bars[0];
      if (!clean) continue;
      bars.set(key, { ...clean, order: p.value.order, updatedAt: r.updatedAt });
      if (key in tombstones) {
        tombstones = { ...tombstones };
        delete tombstones[key];
      }
    } else if (p.kind === 'log') {
      const key = p.name.slice(4);
      if (r.deleted || !p.value) {
        if (!bars.has(key)) delete focusLog[key];
        continue;
      }
      if (key in tombstones && !bars.has(key)) continue;
      focusLog = mergeFocusLogs(focusLog, { [key]: p.value });
    } else if (p.kind === 'dlog') {
      const id = parseDlogName(p.name);
      if (!id) continue;
      if (r.deleted || !p.value) {
        if (!bars.has(id.barKey) && deviceLogs[id.dev]) {
          const rest = { ...deviceLogs[id.dev] };
          delete rest[id.barKey];
          deviceLogs = { ...deviceLogs, [id.dev]: rest };
        }
        continue;
      }
      if (id.barKey in tombstones && !bars.has(id.barKey)) continue;
      deviceLogs = { ...deviceLogs, [id.dev]: mergeFocusLogs(deviceLogs[id.dev] ?? {}, { [id.barKey]: p.value }) };
    } else if (p.kind === 'settings' && r.updatedAt > settingsAt) {
      settings = { ...settings, theme: p.value.theme, notifications: p.value.notifications };
      settingsAt = r.updatedAt;
    }
  }
  return {
    doc: { ...doc, bars: normalizeOrder([...bars.values()]), focusLog, deviceLogs, tombstones, settings },
    settingsAt,
  };
}

/* ---------------------------------------------------------- the engine */

export interface SyncResult {
  doc: Doc;
  state: SyncState;
  /** True when pulled data changed the local Doc. */
  changed: boolean;
  pulled: number;
  pushed: number;
  /** Records that could not be decrypted (skipped). */
  errors: number;
}

const PAGE = 200;

/** One full sync round: pull and merge, then push local changes. */
export async function syncOnce(doc: Doc, state: SyncState, keys: SyncKeys, backend: SyncBackend, now = Date.now()): Promise<SyncResult> {
  const uid = backend.uid();
  let cursor = state.cursor;
  const incoming: Incoming[] = [];
  let errors = 0;
  for (;;) {
    const page = await backend.pull(cursor, PAGE);
    cursor = page.cursor;
    for (const rec of page.records) {
      try {
        const payload = await open<Payload>(keys, `${uid}|${rec.rid}`, rec);
        if (rec.deviceId === state.deviceId && state.pushed[payload.name]) continue; // our own echo
        incoming.push({ payload, deleted: rec.deleted, updatedAt: rec.updatedAt, deviceId: rec.deviceId });
      } catch (e) {
        if (e instanceof DecryptError) errors++;
        else throw e;
      }
    }
    if (!page.hasMore || page.records.length === 0) break;
  }

  const before = hashValue(doc);
  const merged = applyPull(doc, state, incoming, now);
  const next: SyncState = { ...state, cursor, settingsAt: merged.settingsAt, pushed: { ...state.pushed } };
  // Pulled records that now match local content need no push back.
  const localNow = new Map(docToRecords(merged.doc, now).map((r) => [r.name, r]));
  for (const r of incoming) {
    const mine = localNow.get(r.payload.name);
    if (mine && mine.hash === hashValue({ d: r.deleted, v: r.payload.value })) next.pushed[r.payload.name] = mine.hash;
  }

  const toPush = planPush(merged.doc, next, now);
  if (toPush.length) {
    const records: RemoteRecord[] = [];
    for (const r of toPush) {
      const rid = await recordId(keys, r.name);
      const sealed = await seal(keys, `${uid}|${rid}`, r.payload);
      records.push({ rid, ...sealed, deleted: r.deleted, updatedAt: r.updatedAt, deviceId: state.deviceId });
    }
    await backend.push(records);
    for (const r of toPush) next.pushed[r.name] = r.hash;
    if (toPush.some((r) => r.name === 'settings')) next.settingsAt = Math.max(next.settingsAt, now);
  }
  next.lastSyncAt = now;
  return { doc: merged.doc, state: next, changed: hashValue(merged.doc) !== before, pulled: incoming.length, pushed: toPush.length, errors };
}

/* --------------------------------------------------------- account keys */

export interface NewAccount {
  keys: SyncKeys;
  /** Show once; the user must confirm they saved it. */
  recoveryKey: string;
  account: AccountKeys;
}

/** Create the data key, wrap it with the passphrase and a new recovery key. Not uploaded yet. */
export async function createAccountKeys(passphrase: string, now = Date.now(), iterations = PBKDF2_ITERATIONS): Promise<NewAccount> {
  if (passphrase.length < 10) throw new WrongKeyError('Use at least 10 characters for the sync passphrase.');
  const keys = await generateDataKey();
  const recoveryBytes = randomBytes(32);
  const account: AccountKeys = {
    passphrase: await wrapWithPassphrase(keys, passphrase, iterations),
    recovery: await wrapWithRecoveryKey(keys, recoveryBytes),
    keyCheck: await makeKeyCheck(keys),
    createdAt: now,
  };
  return { keys, recoveryKey: formatRecoveryKey(recoveryBytes), account };
}

export async function unlockWithPassphrase(account: AccountKeys, passphrase: string): Promise<SyncKeys> {
  const keys = await unwrapWithPassphrase(account.passphrase, passphrase);
  if (!(await verifyKeyCheck(keys, account.keyCheck))) throw new WrongKeyError('Wrong passphrase.');
  return keys;
}

export async function unlockWithRecoveryKey(account: AccountKeys, recoveryKey: string): Promise<SyncKeys> {
  const keys = await unwrapWithRecoveryKey(account.recovery, recoveryKey);
  if (!(await verifyKeyCheck(keys, account.keyCheck))) throw new WrongKeyError('Wrong recovery key.');
  return keys;
}

/** Re-wrap the same data key with a new passphrase (records stay readable). */
export async function changePassphrase(account: AccountKeys, keys: SyncKeys, newPassphrase: string, iterations = PBKDF2_ITERATIONS): Promise<AccountKeys> {
  if (newPassphrase.length < 10) throw new WrongKeyError('Use at least 10 characters for the sync passphrase.');
  return { ...account, passphrase: await wrapWithPassphrase(keys, newPassphrase, iterations) };
}

/* ---------------------------------------------------- in-memory backend */

/** Test / offline double of a backend shared by several simulated devices. */
export class MemoryBackend implements SyncBackend {
  account: AccountKeys | null = null;
  records = new Map<string, RemoteRecord>();
  private clock = 0;
  constructor(private readonly user = 'user-1') {}
  uid() {
    return this.user;
  }
  async getAccount() {
    return this.account;
  }
  async putAccount(a: AccountKeys) {
    this.account = a;
  }
  /** Like Firestore: one timestamp per batch, total order by (serverAt, rid). */
  async pull(cursor: string, limit: number): Promise<PullPage> {
    const [at, id] = cursor ? [Number(cursor.split('|')[0]), cursor.split('|')[1]!] : [-1, ''];
    const all = [...this.records.values()]
      .filter((r) => (r.serverAt ?? 0) > at || ((r.serverAt ?? 0) === at && r.rid > id))
      .sort((a, b) => (a.serverAt ?? 0) - (b.serverAt ?? 0) || (a.rid < b.rid ? -1 : 1));
    const page = all.slice(0, limit);
    const last = page[page.length - 1];
    return { records: page, cursor: last ? `${last.serverAt}|${last.rid}` : cursor, hasMore: all.length > limit };
  }
  async push(records: RemoteRecord[]) {
    const at = ++this.clock;
    for (const r of records) this.records.set(r.rid, { ...r, serverAt: at });
  }
  async deleteAll() {
    this.records.clear();
    this.account = null;
  }
}
