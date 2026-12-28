import { mergeFocusLogs } from './pomodoro';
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

/** Merge two copies of the document by bar `key`, keeping the copy with the newer `updatedAt`. */
export function mergeDocs(a: Doc, b: Doc): Doc {
  const byKey = new Map<string, Bar>();
  for (const bar of [...a.bars, ...b.bars]) {
    const prev = byKey.get(bar.key);
    if (!prev || bar.updatedAt > prev.updatedAt) byKey.set(bar.key, bar);
  }
  return {
    schemaVersion: Math.max(a.schemaVersion, b.schemaVersion),
    bars: normalizeOrder([...byKey.values()]),
    settings: { ...a.settings, ...b.settings },
    focusLog: mergeFocusLogs(a.focusLog, b.focusLog),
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
