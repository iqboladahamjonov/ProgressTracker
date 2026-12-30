import { createBar, dayKey, emptyDoc } from '@progress-tracker/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { ChromeStorageAdapter } from '../src/chromeStorage';

type Items = Record<string, unknown>;
type Listener = (changes: Record<string, { newValue?: unknown }>, area: string) => void;

function fakeArea(area: string, listeners: Set<Listener>, quotaBytes = Infinity) {
  const data: Items = {};
  return {
    data,
    async get(keys: string[] | null) {
      if (keys === null) return JSON.parse(JSON.stringify(data)) as Items;
      return Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]]));
    },
    async set(items: Items) {
      const size = JSON.stringify({ ...data, ...items }).length;
      if (size > quotaBytes) throw new Error('QUOTA_BYTES quota exceeded');
      Object.assign(data, JSON.parse(JSON.stringify(items)));
      listeners.forEach((l) => l(Object.fromEntries(Object.keys(items).map((k) => [k, {}])), area));
    },
    async remove(keys: string[]) {
      keys.forEach((k) => delete data[k]);
    },
  };
}

function installChrome(syncQuota = Infinity) {
  const listeners = new Set<Listener>();
  const sync = fakeArea('sync', listeners, syncQuota);
  const local = fakeArea('local', listeners);
  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: {
      sync,
      local,
      onChanged: { addListener: (l: Listener) => listeners.add(l), removeListener: (l: Listener) => listeners.delete(l) },
    },
  };
  return { sync, local };
}

const T0 = 1_700_000_000_000;

describe('ChromeStorageAdapter', () => {
  beforeEach(() => installChrome());

  it('stores one sync item per bar plus meta, and round-trips', async () => {
    const { sync } = installChrome();
    const a = new ChromeStorageAdapter({ debounceMs: 0 });
    const bars = [createBar({ type: 'counter', name: 'a' }, T0, 0), createBar({ type: 'timer', name: 'b' }, T0, 1)];
    await a.save({ ...emptyDoc(), bars });
    expect(Object.keys(sync.data).sort()).toEqual(['bar:' + bars[0]!.key, 'bar:' + bars[1]!.key, 'meta'].sort());
    const loaded = await new ChromeStorageAdapter().load();
    expect(loaded.bars.map((b) => b.name)).toEqual(['a', 'b']);
  });

  it('removes deleted bars from sync', async () => {
    const { sync } = installChrome();
    const a = new ChromeStorageAdapter({ debounceMs: 0 });
    const bar = createBar({ type: 'counter', name: 'a' }, T0, 0);
    await a.save({ ...emptyDoc(), bars: [bar] });
    await a.save({ ...emptyDoc(), bars: [] });
    expect(Object.keys(sync.data)).toEqual(['meta']);
  });

  it('keeps per-device history in dlog items that 1.1.0 neither reads nor removes', async () => {
    const { sync } = installChrome();
    const a = new ChromeStorageAdapter({ debounceMs: 0 });
    const p = createBar({ type: 'pomodoro', name: 'p' }, T0, 0);
    const day = dayKey(Date.now());
    const entry = { [day]: { focusMs: 60_000, pomodoros: 0, goalMs: 60_000 } };
    await a.save({ ...emptyDoc(), bars: [p], focusLog: { [p.key]: entry }, deviceLogs: { aaaaaaaaaaaa: { [p.key]: entry } } });
    expect(Object.keys(sync.data).sort()).toEqual([`bar:${p.key}`, `dlog:${p.key}:aaaaaaaaaaaa`, `log:${p.key}`, 'meta'].sort());
    const loaded = await new ChromeStorageAdapter().load();
    expect(loaded.deviceLogs).toEqual({ aaaaaaaaaaaa: { [p.key]: entry } });
    // 1.1.0 removes only bar:/log: items it read but did not keep; the dlog: prefix is outside both.
    const v110Removes = (k: string) => k.startsWith('bar:') || k.startsWith('log:');
    expect(v110Removes(`dlog:${p.key}:aaaaaaaaaaaa`)).toBe(false);
    await a.save({ ...emptyDoc(), bars: [] });
    expect(Object.keys(sync.data)).toEqual(['meta']);
  });

  it('falls back to local storage when sync quota is exceeded, losing nothing', async () => {
    const { local } = installChrome(300);
    const a = new ChromeStorageAdapter({ debounceMs: 0 });
    const bars = Array.from({ length: 5 }, (_, i) => createBar({ type: 'counter', name: 'bar ' + i }, T0, i));
    await a.save({ ...emptyDoc(), bars });
    expect(a.status()).toMatch(/Browser sync is full/);
    expect(local.data.mode).toBe('local');
    const reloaded = await new ChromeStorageAdapter().load();
    expect(reloaded.bars).toHaveLength(5);
  });

  it('notifies subscribers of changes from other views', async () => {
    installChrome();
    const viewA = new ChromeStorageAdapter({ debounceMs: 0 });
    const viewB = new ChromeStorageAdapter({ debounceMs: 0 });
    const seen = new Promise<number>((resolve) => viewB.subscribe((d) => resolve(d.bars.length)));
    await viewA.save({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'x' }, T0)] });
    expect(await seen).toBe(1);
  });

  it('force sync merges by key, newer copy wins', async () => {
    installChrome();
    const a = new ChromeStorageAdapter({ debounceMs: 0 });
    const bar = createBar({ type: 'counter', name: 'old' }, T0, 0);
    await a.save({ ...emptyDoc(), bars: [bar] });
    // Another device writes a newer copy directly to sync.
    await chrome.storage.sync.set({ ['bar:' + bar.key]: { ...bar, name: 'new', updatedAt: T0 + 10 } });
    const { doc, message } = await a.forceSync();
    expect(doc.bars[0]?.name).toBe('new');
    expect(message).toMatch(/Synced 1 bar/);
  });
});

describe('ChromeStorageAdapter reload race', () => {
  it('does not reload stale data while its own sync write is in flight', async () => {
    const { sync } = installChrome();
    const view = new ChromeStorageAdapter({ debounceMs: 0 });
    const bar = createBar({ type: 'counter', name: 'c', current: 1 }, T0, 0);
    await view.save({ ...emptyDoc(), bars: [bar] });
    // Make the next sync write slow (Chrome sync is slower than local).
    const realSet = sync.set.bind(sync);
    sync.set = async (items) => {
      await new Promise((r) => setTimeout(r, 400));
      return realSet(items);
    };
    const seen: number[] = [];
    view.subscribe((d) => seen.push(d.bars[0]!.current));
    await view.save({ ...emptyDoc(), bars: [{ ...bar, current: 2, updatedAt: T0 + 1 }] });
    await new Promise((r) => setTimeout(r, 700));
    expect(seen.every((v) => v === 2)).toBe(true);
  });
});
