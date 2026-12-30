import { dropFocusLog, keepHistoryFor, mergeDeviceLogs, mergeFocusLogs } from './pomodoro';
import { normalizeOrder } from './reducers';
import type { Bar, Doc } from './types';

/** Platform persistence boundary: chrome.storage, Capacitor Preferences, Tauri store, memory. */
export interface StorageAdapter {
  load(): Promise<Doc>;
  save(doc: Doc): Promise<void>;
  /** Called when another view/device changes the stored document. Returns an unsubscribe fn. */
  subscribe(listener: (doc: Doc) => void): () => void;
  /** Re-read every backing store, merge, write back. Returns the merged doc. */
  forceSync(): Promise<{ doc: Doc; message: string }>;
  /** Short human-readable status, e.g. "Synced" or "Sync off: storage full". */
  status(): string;
}

export const TOMBSTONE_TTL_MS = 90 * 24 * 3600_000;

/** Merge deletion markers (latest time wins) and drop markers older than 90 days. */
export function mergeTombstones(a: Record<string, number>, b: Record<string, number>, now = Date.now()): Record<string, number> {
  const out: Record<string, number> = {};
  for (const src of [a, b]) {
    for (const [k, t] of Object.entries(src)) {
      if (now - t > TOMBSTONE_TTL_MS) continue;
      out[k] = Math.max(out[k] ?? 0, t);
    }
  }
  return out;
}

/** Record a deletion marker for `key` (and remove the bar and its focus history). */
export function deleteBarWithMarker(doc: Doc, key: string, now: number): Doc {
  return {
    ...dropFocusLog(doc, key),
    bars: doc.bars.filter((b) => b.key !== key),
    tombstones: mergeTombstones(doc.tombstones, { [key]: now }, now),
  };
}

/** Remove the deletion marker for `key` (Undo). */
export function clearMarker(doc: Doc, key: string): Doc {
  if (!(key in doc.tombstones)) return doc;
  const tombstones = { ...doc.tombstones };
  delete tombstones[key];
  return { ...doc, tombstones };
}

/**
 * Merge two copies of the document by bar `key`, keeping the copy with the newer `updatedAt`.
 * A deletion marker wins over any copy of the bar that is not newer than the deletion.
 */
export function mergeDocs(a: Doc, b: Doc, now = Date.now()): Doc {
  const tombstones = mergeTombstones(a.tombstones, b.tombstones, now);
  const byKey = new Map<string, Bar>();
  for (const bar of [...a.bars, ...b.bars]) {
    const prev = byKey.get(bar.key);
    if (!prev || bar.updatedAt > prev.updatedAt) byKey.set(bar.key, bar);
  }
  const bars = [...byKey.values()].filter((bar) => !(bar.key in tombstones) || bar.updatedAt > tombstones[bar.key]!);
  const live = new Set(bars.map((x) => x.key));
  const history = keepHistoryFor(
    { ...a, focusLog: mergeFocusLogs(a.focusLog, b.focusLog), deviceLogs: mergeDeviceLogs(a.deviceLogs, b.deviceLogs) },
    live,
  );
  // A bar edited after its deletion is alive again: its marker no longer applies.
  for (const k of live) delete tombstones[k];
  return {
    schemaVersion: Math.max(a.schemaVersion, b.schemaVersion),
    bars: normalizeOrder(bars),
    settings: { ...a.settings, ...b.settings },
    ...history,
    tombstones,
  };
}

/** Replace or merge an imported document into the current one. */
export function importInto(current: Doc, imported: Doc, mode: 'replace' | 'merge'): Doc {
  if (mode === 'replace') return imported;
  return mergeDocs(current, imported);
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export class MemoryAdapter implements StorageAdapter {
  private listeners = new Set<(doc: Doc) => void>();
  constructor(private doc: Doc) {}
  async load() {
    return clone(this.doc);
  }
  async save(doc: Doc) {
    this.doc = clone(doc);
    this.listeners.forEach((l) => l(clone(this.doc)));
  }
  subscribe(listener: (doc: Doc) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  async forceSync() {
    return { doc: clone(this.doc), message: 'Saved in memory only' };
  }
  status() {
    return 'Not synced (memory)';
  }
}
