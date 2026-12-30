import { describe, expect, it } from 'vitest';
import {
  createAccountKeys,
  createBar,
  dayEntry,
  changePassphrase,
  deleteBarWithMarker,
  emptyDoc,
  MemoryBackend,
  newSyncState,
  planPush,
  stepCounter,
  syncOnce,
  unlockWithPassphrase,
  unlockWithRecoveryKey,
  type Doc,
  type SyncKeys,
  type SyncState,
} from '../src';

const FAST = 1000;
const T0 = 1_800_000_000_000;
const MIN = 60_000;

interface Device {
  doc: Doc;
  state: SyncState;
}
const device = (doc: Doc = emptyDoc()): Device => ({ doc, state: newSyncState() });

async function sync(d: Device, keys: SyncKeys, backend: MemoryBackend, now: number) {
  const r = await syncOnce(d.doc, d.state, keys, backend, now);
  d.doc = r.doc;
  d.state = r.state;
  return r;
}

async function setup() {
  const backend = new MemoryBackend();
  const acc = await createAccountKeys('correct horse battery', T0, FAST);
  await backend.putAccount(acc.account);
  return { backend, keys: acc.keys, recoveryKey: acc.recoveryKey };
}

describe('account keys', () => {
  it('unlock with passphrase or recovery key; wrong ones fail; passphrase change keeps the data key', async () => {
    const { backend, keys, recoveryKey } = await setup();
    const acc = (await backend.getAccount())!;
    expect((await unlockWithPassphrase(acc, 'correct horse battery')).raw).toEqual(keys.raw);
    expect((await unlockWithRecoveryKey(acc, recoveryKey)).raw).toEqual(keys.raw);
    await expect(unlockWithPassphrase(acc, 'nope nope nope')).rejects.toThrow('Wrong passphrase.');
    const changed = await changePassphrase(acc, keys, 'a brand new phrase', FAST);
    expect((await unlockWithPassphrase(changed, 'a brand new phrase')).raw).toEqual(keys.raw);
    await expect(createAccountKeys('short')).rejects.toThrow(/10 characters/);
  });
});

describe('sync engine', () => {
  it('pages through a large batch that shares one server timestamp', async () => {
    const { backend, keys } = await setup();
    const bars = Array.from({ length: 450 }, (_, i) => createBar({ type: 'counter', name: `bar ${i}` }, T0, i));
    const a = device({ ...emptyDoc(), bars });
    await sync(a, keys, backend, T0);
    expect(new Set([...backend.records.values()].map((r) => r.serverAt)).size).toBe(1);
    const b = device();
    await sync(b, keys, backend, T0 + 1);
    expect(b.doc.bars).toHaveLength(450);
  });

  it('first upload, then a second device gets the union of both (Chrome ↔ Edge)', async () => {
    const { backend, keys } = await setup();
    const chrome = device({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'Essay' }, T0, 0)] });
    const edge = device({ ...emptyDoc(), bars: [createBar({ type: 'timer', name: 'Reading' }, T0, 0)] });
    await sync(chrome, keys, backend, T0 + 1);
    await sync(edge, keys, backend, T0 + 2);
    await sync(chrome, keys, backend, T0 + 3);
    const names = (d: Device) => d.doc.bars.map((b) => b.name).sort();
    expect(names(chrome)).toEqual(['Essay', 'Reading']);
    expect(names(edge)).toEqual(['Essay', 'Reading']);
  });

  it('backend only stores ciphertext and opaque IDs', async () => {
    const { backend, keys } = await setup();
    const d = device({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'Secret thesis', note: 'private' }, T0, 0)] });
    await sync(d, keys, backend, T0);
    const dump = JSON.stringify([...backend.records.values()]);
    expect(dump).not.toMatch(/Secret thesis|private|counter/);
    expect(dump).not.toContain(d.doc.bars[0]!.key);
  });

  it('an edit propagates, and a repeated sync pushes nothing (idempotent)', async () => {
    const { backend, keys } = await setup();
    const a = device({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'Words', current: 100 }, T0, 0)] });
    const b = device();
    await sync(a, keys, backend, T0);
    await sync(b, keys, backend, T0 + 1);
    a.doc = { ...a.doc, bars: [stepCounter(a.doc.bars[0]!, 5, T0 + 10)] };
    await sync(a, keys, backend, T0 + 11);
    const r = await sync(b, keys, backend, T0 + 12);
    expect(b.doc.bars[0]!.current).toBe(105);
    expect(r.changed).toBe(true);
    expect((await sync(b, keys, backend, T0 + 13)).pushed).toBe(0);
    expect((await sync(a, keys, backend, T0 + 14)).pushed).toBe(0);
  });

  it('conflict: the newer edit wins on both devices', async () => {
    const { backend, keys } = await setup();
    const bar = createBar({ type: 'counter', name: 'Original' }, T0, 0);
    const a = device({ ...emptyDoc(), bars: [bar] });
    const b = device();
    await sync(a, keys, backend, T0);
    await sync(b, keys, backend, T0 + 1);
    a.doc = { ...a.doc, bars: [{ ...a.doc.bars[0]!, name: 'A at 10:00', updatedAt: T0 + 10 * MIN }] };
    b.doc = { ...b.doc, bars: [{ ...b.doc.bars[0]!, name: 'B at 10:05', updatedAt: T0 + 15 * MIN }] };
    await sync(a, keys, backend, T0 + 20 * MIN);
    await sync(b, keys, backend, T0 + 21 * MIN);
    await sync(a, keys, backend, T0 + 22 * MIN);
    expect(a.doc.bars[0]!.name).toBe('B at 10:05');
    expect(b.doc.bars[0]!.name).toBe('B at 10:05');
  });

  it('a deleted bar disappears on the other device and does not come back', async () => {
    const { backend, keys } = await setup();
    const keep = createBar({ type: 'counter', name: 'keep' }, T0, 0);
    const gone = createBar({ type: 'counter', name: 'gone' }, T0, 1);
    const a = device({ ...emptyDoc(), bars: [keep, gone] });
    const b = device();
    await sync(a, keys, backend, T0);
    await sync(b, keys, backend, T0 + 1);
    a.doc = deleteBarWithMarker(a.doc, gone.key, T0 + 100);
    await sync(a, keys, backend, T0 + 101);
    await sync(b, keys, backend, T0 + 102);
    await sync(a, keys, backend, T0 + 103);
    expect(b.doc.bars.map((x) => x.name)).toEqual(['keep']);
    expect(a.doc.bars.map((x) => x.name)).toEqual(['keep']);
    expect(b.doc.tombstones[gone.key]).toBe(T0 + 100);
  });

  it('focus history from two devices merges day by day without decreasing', async () => {
    const { backend, keys } = await setup();
    const p = createBar({ type: 'pomodoro', name: 'Deep work' }, T0, 0);
    const day = '2027-01-15';
    const a = device({ ...emptyDoc(), bars: [p], focusLog: { [p.key]: { [day]: { focusMs: 50 * MIN, pomodoros: 2, goalMs: 120 * MIN } } } });
    const b = device({ ...emptyDoc(), bars: [p], focusLog: { [p.key]: { [day]: { focusMs: 30 * MIN, pomodoros: 1, goalMs: 120 * MIN } } } });
    await sync(a, keys, backend, T0);
    await sync(b, keys, backend, T0 + 1);
    await sync(a, keys, backend, T0 + 2);
    for (const d of [a, b]) expect(d.doc.focusLog[p.key]![day]).toMatchObject({ focusMs: 50 * MIN, pomodoros: 2 });
  });

  it('per-device history: 50 min on laptop A and 30 on laptop B the same day show 80 on both', async () => {
    const { backend, keys } = await setup();
    const p = createBar({ type: 'pomodoro', name: 'Deep work' }, T0, 0);
    const day = '2027-01-15';
    const entry = (focusMs: number) => ({ [p.key]: { [day]: { focusMs, pomodoros: 1, goalMs: 120 * MIN } } });
    const a = device({ ...emptyDoc(), bars: [p], deviceLogs: { aaaaaaaaaaaa: entry(50 * MIN) } });
    const b = device({ ...emptyDoc(), bars: [p], deviceLogs: { bbbbbbbbbbbb: entry(30 * MIN) } });
    await sync(a, keys, backend, T0);
    await sync(b, keys, backend, T0 + 1);
    await sync(a, keys, backend, T0 + 2);
    for (const d of [a, b]) expect(dayEntry(d.doc, p.key, day)).toMatchObject({ focusMs: 80 * MIN, pomodoros: 2 });
    expect((await sync(a, keys, backend, T0 + 3)).pushed).toBe(0);
    expect((await sync(b, keys, backend, T0 + 4)).pushed).toBe(0);
    for (const d of [a, b]) expect(dayEntry(d.doc, p.key, day)?.focusMs).toBe(80 * MIN);
  });

  it('deleting a bar also deletes every device history record for it', async () => {
    const { backend, keys } = await setup();
    const p = createBar({ type: 'pomodoro', name: 'Deep work' }, T0, 0);
    const entry = { [p.key]: { '2027-01-15': { focusMs: MIN, pomodoros: 0, goalMs: MIN } } };
    const a = device({ ...emptyDoc(), bars: [p], deviceLogs: { aaaaaaaaaaaa: entry } });
    const b = device({ ...emptyDoc(), bars: [p], deviceLogs: { bbbbbbbbbbbb: entry } });
    await sync(a, keys, backend, T0);
    await sync(b, keys, backend, T0 + 1);
    await sync(a, keys, backend, T0 + 2);
    a.doc = deleteBarWithMarker(a.doc, p.key, T0 + 100);
    await sync(a, keys, backend, T0 + 101);
    await sync(b, keys, backend, T0 + 102);
    expect(b.doc.deviceLogs).toEqual({});
    const live = [...backend.records.values()].filter((r) => !r.deleted);
    expect(live).toHaveLength(1); // only the settings record
  });

  it('theme syncs but the toolbar-click choice stays per browser', async () => {
    const { backend, keys } = await setup();
    const chrome = device();
    const edge = device({ ...emptyDoc(), settings: { ...emptyDoc().settings, toolbarClick: 'popup' } });
    await sync(chrome, keys, backend, T0);
    await sync(edge, keys, backend, T0 + 1);
    chrome.doc = { ...chrome.doc, settings: { ...chrome.doc.settings, theme: 'dark' } };
    await sync(chrome, keys, backend, T0 + 10);
    await sync(edge, keys, backend, T0 + 11);
    expect(edge.doc.settings).toMatchObject({ theme: 'dark', toolbarClick: 'popup' });
    expect(chrome.doc.settings.toolbarClick).toBe('sidePanel');
  });

  it('tampered records are skipped and reported, local data is kept', async () => {
    const { backend, keys } = await setup();
    const a = device({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'x' }, T0, 0)] });
    await sync(a, keys, backend, T0);
    const [rid, rec] = [...backend.records.entries()][0]!;
    backend.records.set(rid, { ...rec, ct: rec.ct.slice(0, -4) + 'AAAA' });
    const b = device({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'mine' }, T0, 0)] });
    const r = await sync(b, keys, backend, T0 + 1);
    expect(r.errors).toBe(1);
    expect(b.doc.bars.map((x) => x.name)).toContain('mine');
  });

  it('offline: changes made between syncs are all pushed on the next round', async () => {
    const { backend, keys } = await setup();
    const a = device();
    await sync(a, keys, backend, T0);
    a.doc = { ...a.doc, bars: [createBar({ type: 'counter', name: 'one' }, T0 + 1, 0), createBar({ type: 'counter', name: 'two' }, T0 + 2, 1)] };
    expect(planPush(a.doc, a.state, T0 + 3).map((r) => r.name).filter((n) => n.startsWith('bar:'))).toHaveLength(2);
    const r = await sync(a, keys, backend, T0 + 3);
    expect(r.pushed).toBeGreaterThanOrEqual(2);
  });
});
