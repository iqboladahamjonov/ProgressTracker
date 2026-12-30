import { dlogName, emptyDoc, mergeDocs, migrate, parseDlogName, type Bar, type Doc, type StorageAdapter } from '@progress-tracker/core';

/**
 * chrome.storage adapter.
 * - sync: one item per bar (`bar:<key>`), one per Pomodoro history written by 1.1.0 (`log:<key>`), one per
 *   bar and device for newer history (`dlog:<key>:<device>`, which 1.1.0 neither reads nor removes), plus `meta`, so each item
 *   stays under the 8 KB per-item quota and edits only rewrite the changed bar.
 * - local: a full backup copy (`doc`) on every save, and the fallback store when sync is full.
 */
const META = 'meta';
const BAR = 'bar:';
/** Per-bar Pomodoro history (≤90 days ≈ 6 KB, within the 8 KB per-item quota). */
const LOG = 'log:';
/** Per-bar, per-device Pomodoro history (1.2+). */
const DLOG = 'dlog:';
const LOCAL_DOC = 'doc';
const LOCAL_MODE = 'mode';

type Mode = 'sync' | 'local';
type Items = Record<string, unknown>;

interface Meta {
  schemaVersion: number;
  settings: Doc['settings'];
  tombstones?: Doc['tombstones'];
}

export interface ChromeStorageOptions {
  /** Coalesce rapid saves (e.g. counter clicks) to respect sync write-rate limits. */
  debounceMs?: number;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class ChromeStorageAdapter implements StorageAdapter {
  private mode: Mode = 'sync';
  private statusText = 'Synced with your browser';
  private current: Doc = emptyDoc();
  private written = new Map<string, string>(); // sync key -> JSON last written/read
  private pending: Doc | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private flushing: Promise<void> = Promise.resolve();
  private inFlight = 0;
  private readonly debounceMs: number;

  constructor(opts: ChromeStorageOptions = {}) {
    this.debounceMs = opts.debounceMs ?? 400;
  }

  status() {
    return this.statusText;
  }

  private async readSync(): Promise<Doc | null> {
    const items = (await chrome.storage.sync.get(null)) as Items;
    this.written.clear();
    for (const [k, v] of Object.entries(items)) this.written.set(k, JSON.stringify(v));
    const meta = items[META] as Meta | undefined;
    if (!meta) return null;
    const bars = Object.entries(items)
      .filter(([k]) => k.startsWith(BAR))
      .map(([, v]) => v as Bar);
    const focusLog = Object.fromEntries(
      Object.entries(items)
        .filter(([k]) => k.startsWith(LOG))
        .map(([k, v]) => [k.slice(LOG.length), v]),
    );
    const deviceLogs: Doc['deviceLogs'] = {};
    for (const [k, v] of Object.entries(items)) {
      const id = k.startsWith(DLOG) ? parseDlogName(k) : null;
      if (id) (deviceLogs[id.dev] ??= {})[id.barKey] = v as Doc['focusLog'][string];
    }
    return migrate({ schemaVersion: meta.schemaVersion, settings: meta.settings, tombstones: meta.tombstones, bars, focusLog, deviceLogs });
  }

  private async readLocal(): Promise<{ doc: Doc | null; mode: Mode }> {
    const items = (await chrome.storage.local.get([LOCAL_DOC, LOCAL_MODE])) as Items;
    return {
      doc: items[LOCAL_DOC] ? migrate(items[LOCAL_DOC]) : null,
      mode: items[LOCAL_MODE] === 'local' ? 'local' : 'sync',
    };
  }

  async load(): Promise<Doc> {
    const local = await this.readLocal();
    this.mode = local.mode;
    let doc: Doc | null;
    if (this.mode === 'local') {
      doc = local.doc;
      this.statusText = 'Browser sync is full — saved on this device';
    } else {
      doc = (await this.readSync()) ?? local.doc;
      this.statusText = 'Synced with your browser';
    }
    this.current = doc ?? emptyDoc();
    return this.current;
  }

  save(doc: Doc): Promise<void> {
    this.current = doc;
    this.pending = doc;
    clearTimeout(this.timer);
    if (this.debounceMs <= 0) return this.flush();
    return new Promise((resolve, reject) => {
      this.timer = setTimeout(() => this.flush().then(resolve, reject), this.debounceMs);
    });
  }

  /** Write the pending document now. */
  flush(): Promise<void> {
    this.flushing = this.flushing.then(() => this.write());
    return this.flushing;
  }

  private async write(): Promise<void> {
    const doc = this.pending;
    this.pending = null;
    if (!doc) return;
    this.inFlight++;
    try {
      await this.writeDoc(doc);
    } finally {
      this.inFlight--;
    }
  }

  private async writeDoc(doc: Doc): Promise<void> {
    await chrome.storage.local.set({ [LOCAL_DOC]: doc });
    if (this.mode === 'local') return;

    const next: Items = { [META]: { schemaVersion: doc.schemaVersion, settings: doc.settings, tombstones: doc.tombstones } satisfies Meta };
    for (const bar of doc.bars) next[BAR + bar.key] = bar;
    for (const [key, days] of Object.entries(doc.focusLog)) if (Object.keys(days).length) next[LOG + key] = days;
    for (const [dev, log] of Object.entries(doc.deviceLogs)) {
      for (const [key, days] of Object.entries(log)) if (Object.keys(days).length) next[dlogName(key, dev)] = days;
    }
    const changed: Items = {};
    for (const [k, v] of Object.entries(next)) {
      if (this.written.get(k) !== JSON.stringify(v)) changed[k] = v;
    }
    const removed = [...this.written.keys()].filter((k) => (k.startsWith(BAR) || k.startsWith(LOG) || k.startsWith(DLOG)) && !(k in next));
    try {
      if (Object.keys(changed).length) await chrome.storage.sync.set(changed);
      if (removed.length) await chrome.storage.sync.remove(removed);
      for (const [k, v] of Object.entries(changed)) this.written.set(k, JSON.stringify(v));
      for (const k of removed) this.written.delete(k);
      this.statusText = 'Synced with your browser';
    } catch (e) {
      const msg = errorText(e);
      if (/QUOTA_BYTES/.test(msg)) {
        // Sync is full: keep working on this device; data is already in local.
        this.mode = 'local';
        await chrome.storage.local.set({ [LOCAL_MODE]: 'local' });
        this.statusText = 'Browser sync is full — saved on this device';
      } else if (/MAX_WRITE_OPERATIONS|MAX_SUSTAINED/.test(msg)) {
        // Rate limited: saved locally; retry the sync write shortly.
        this.statusText = 'Sync paused (too many changes) — saved on this device, retrying';
        this.pending = this.pending ?? doc;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), 60_000);
      } else {
        this.statusText = `Sync error: ${msg} — saved on this device`;
      }
    }
  }

  subscribe(listener: (doc: Doc) => void): () => void {
    let t: ReturnType<typeof setTimeout> | undefined;
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      const relevant =
        (area === 'sync' && Object.keys(changes).some((k) => k === META || k.startsWith(BAR) || k.startsWith(LOG) || k.startsWith(DLOG))) ||
        (area === 'local' && (LOCAL_DOC in changes || LOCAL_MODE in changes));
      if (!relevant) return;
      clearTimeout(t);
      const reload = () => {
        // While our own write is pending or half-done (local written, sync not yet), storage is
        // older than what this view shows. Wait, then reload so other devices' changes still land.
        if (this.pending || this.inFlight) {
          t = setTimeout(reload, 300);
          return;
        }
        void this.load().then(listener);
      };
      t = setTimeout(reload, 150);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }

  async forceSync(): Promise<{ doc: Doc; message: string }> {
    clearTimeout(this.timer);
    await this.flush();
    const local = await this.readLocal();
    const synced = await this.readSync();
    let merged = this.current;
    if (synced) merged = mergeDocs(merged, synced);
    if (local.mode === 'local' && local.doc) merged = mergeDocs(merged, local.doc);
    // Try sync again even if we had fallen back to local.
    this.mode = 'sync';
    await chrome.storage.local.set({ [LOCAL_MODE]: 'sync' });
    this.pending = merged;
    this.current = merged;
    await this.flush();
    const message =
      this.mode === 'sync'
        ? `Synced ${merged.bars.length} bar(s) at ${new Date().toLocaleTimeString()}`
        : this.statusText;
    return { doc: merged, message };
  }
}
