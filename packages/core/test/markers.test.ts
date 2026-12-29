import { describe, expect, it } from 'vitest';
import {
  clearMarker,
  createBar,
  deleteBarWithMarker,
  emptyDoc,
  importInto,
  mergeDocs,
  migrate,
  parseDoc,
  serializeDoc,
  TOMBSTONE_TTL_MS,
  type Doc,
} from '../src';

const T0 = 1_800_000_000_000;
const DAY = 24 * 3600_000;

function twoCopies() {
  const a = createBar({ type: 'counter', name: 'keep' }, T0, 0);
  const b = createBar({ type: 'counter', name: 'gone' }, T0, 1);
  const doc: Doc = { ...emptyDoc(), bars: [a, b] };
  return { doc, a, b };
}

describe('deletion markers', () => {
  it('a deleted bar is not brought back by merging an older copy (Force Sync bug)', () => {
    const { doc, b } = twoCopies();
    const here = deleteBarWithMarker(doc, b.key, T0 + 1000);
    const merged = mergeDocs(here, doc, T0 + 2000);
    expect(merged.bars.map((x) => x.name)).toEqual(['keep']);
    expect(merged.tombstones[b.key]).toBe(T0 + 1000);
    // Order of arguments must not matter.
    expect(mergeDocs(doc, here, T0 + 2000).bars.map((x) => x.name)).toEqual(['keep']);
  });

  it('Import → Merge of an old export keeps the bar deleted', () => {
    const { doc, b } = twoCopies();
    const oldExport = parseDoc(serializeDoc(doc), T0);
    const here = deleteBarWithMarker(doc, b.key, T0 + 1000);
    expect(importInto(here, oldExport, 'merge').bars.map((x) => x.name)).toEqual(['keep']);
  });

  it('an edit newer than the deletion wins and clears the marker', () => {
    const { doc, b } = twoCopies();
    const here = deleteBarWithMarker(doc, b.key, T0 + 1000);
    const elsewhere: Doc = { ...doc, bars: doc.bars.map((x) => (x.key === b.key ? { ...x, name: 'renamed', updatedAt: T0 + 5000 } : x)) };
    const merged = mergeDocs(here, elsewhere, T0 + 6000);
    expect(merged.bars.find((x) => x.key === b.key)?.name).toBe('renamed');
    expect(merged.tombstones).toEqual({});
  });

  it('undo (restore as a newer edit + clear marker) survives a merge with the deleted copy', () => {
    const { doc, b } = twoCopies();
    const deleted = deleteBarWithMarker(doc, b.key, T0 + 1000);
    const restored = clearMarker({ ...deleted, bars: [...deleted.bars, { ...b, updatedAt: T0 + 2000 }] }, b.key);
    expect(mergeDocs(restored, deleted, T0 + 3000).bars.map((x) => x.name).sort()).toEqual(['gone', 'keep']);
  });

  it('deleting a Pomodoro bar removes its focus history', () => {
    const p = createBar({ type: 'pomodoro', name: 'P' }, T0, 0);
    const doc: Doc = { ...emptyDoc(), bars: [p], focusLog: { [p.key]: { '2027-01-15': { focusMs: 1, pomodoros: 0, goalMs: 1 } } } };
    const d = deleteBarWithMarker(doc, p.key, T0);
    expect(d.focusLog).toEqual({});
    expect(mergeDocs(d, doc, T0 + 1).focusLog).toEqual({});
  });

  it('markers older than 90 days are dropped', () => {
    const { doc, b } = twoCopies();
    const here = deleteBarWithMarker(doc, b.key, T0);
    expect(mergeDocs(here, emptyDoc(), T0 + TOMBSTONE_TTL_MS + DAY).tombstones).toEqual({});
  });

  it('schema v3: v2 documents migrate with no markers; markers round-trip and filter bars', () => {
    const v2 = { schemaVersion: 2, bars: [{ type: 'counter', name: 'c', key: 'k', updatedAt: 5 }] };
    const m = migrate(v2);
    expect(m.schemaVersion).toBe(3);
    expect(m.tombstones).toEqual({});
    const withMarker = migrate({ schemaVersion: 3, bars: v2.bars, tombstones: { k: 10, bad: 'x' } });
    expect(withMarker.bars).toEqual([]);
    expect(withMarker.tombstones).toEqual({ k: 10 });
  });
});
