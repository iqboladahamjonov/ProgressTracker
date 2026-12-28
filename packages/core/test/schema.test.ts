import { describe, expect, it } from 'vitest';
import {
  MemoryAdapter,
  SCHEMA_VERSION,
  SchemaError,
  createBar,
  emptyDoc,
  importInto,
  mergeDocs,
  migrate,
  parseDoc,
  renderMarkdown,
  serializeDoc,
  type Doc,
} from '../src';
import upstream from './fixtures/diss-export.json';

const T0 = 1_700_000_000_000;

describe('migrate v0 (upstream diss-export.json)', () => {
  const doc = migrate(upstream, T0);
  const rawBars = (upstream as { bars: Array<Record<string, unknown>> }).bars;

  it('imports every bar', () => {
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.bars).toHaveLength(rawBars.length);
    expect(doc.bars.map((b) => b.key)).toEqual(rawBars.map((b) => b.key));
  });
  it('applies running rules and drops unknown fields', () => {
    const clock = doc.bars.find((b) => b.type === 'clock');
    expect(clock?.running).toBe(true);
    // Timers without progress.start are not running, even if upstream said running: true.
    expect(doc.bars.filter((b) => b.type === 'timer').every((b) => !b.running)).toBe(true);
    expect(doc.bars[0]).not.toHaveProperty('curly');
    expect(doc).not.toHaveProperty('barWidth');
  });
  it('keeps values', () => {
    const wc = doc.bars.find((b) => b.name === 'Word Count');
    expect(wc).toMatchObject({ type: 'counter', start: 32550, end: 40000, current: 33855 });
  });
  it('a v0 timer with progress.start keeps running', () => {
    const d = migrate({ bars: [{ key: 'k', type: 'timer', name: 't', start: 0, end: 10, current: 1, progress: { start: T0 } }] }, T0);
    expect(d.bars[0]).toMatchObject({ running: true, progress: { start: T0 } });
  });
});

describe('validation', () => {
  it('rejects non-JSON', () => {
    expect(() => parseDoc('nope')).toThrow(SchemaError);
  });
  it('rejects documents without bars', () => {
    expect(() => migrate({ foo: 1 })).toThrow(/bars/);
  });
  it('rejects newer schema versions', () => {
    expect(() => migrate({ schemaVersion: 99, bars: [] })).toThrow(/newer/);
  });
  it('skips unknown bar types instead of crashing', () => {
    const d = migrate({ schemaVersion: 1, bars: [{ type: 'future-type', name: 'x' }, { type: 'counter', name: 'y' }] });
    expect(d.bars.map((b) => b.name)).toEqual(['y']);
  });
});

describe('export / import', () => {
  it('round trip is identical', () => {
    const doc: Doc = {
      ...emptyDoc(),
      bars: [createBar({ type: 'counter', name: 'a' }, T0, 0), createBar({ type: 'timer', name: 'b' }, T0, 1)],
      settings: { theme: 'dark', notifications: false, toolbarClick: 'popup' },
    };
    expect(parseDoc(serializeDoc(doc))).toEqual(doc);
  });
  it('merge keeps the newer copy by key', () => {
    const a = createBar({ type: 'counter', name: 'old' }, T0, 0);
    const b = { ...a, name: 'new', updatedAt: T0 + 5 };
    const c = createBar({ type: 'counter', name: 'other' }, T0, 1);
    const merged = mergeDocs({ ...emptyDoc(), bars: [b, c] }, { ...emptyDoc(), bars: [a] });
    expect(merged.bars.find((x) => x.key === a.key)?.name).toBe('new');
    expect(merged.bars).toHaveLength(2);
    expect(importInto(emptyDoc(), { ...emptyDoc(), bars: [a] }, 'replace').bars).toHaveLength(1);
  });
  it('memory adapter notifies subscribers', async () => {
    const m = new MemoryAdapter(emptyDoc());
    let seen = 0;
    m.subscribe((d) => (seen = d.bars.length));
    await m.save({ ...emptyDoc(), bars: [createBar({ type: 'counter', name: 'a' }, T0)] });
    expect(seen).toBe(1);
    expect((await m.load()).bars).toHaveLength(1);
  });
});

describe('markdown', () => {
  it('renders the supported subset', () => {
    expect(renderMarkdown('**+45 (take off 2h30 *from* experiments)**')).toBe(
      '<p><strong>+45 (take off 2h30 <em>from</em> experiments)</strong></p>',
    );
    expect(renderMarkdown('[Test Link](http://porganized.com)')).toBe(
      '<p><a href="http://porganized.com" target="_blank" rel="noopener noreferrer">Test Link</a></p>',
    );
    expect(renderMarkdown('a\nb\n\n- x\n- y')).toBe('<p>a<br>b</p><ul><li>x</li><li>y</li></ul>');
  });
  it('neutralises script injection and unsafe links', () => {
    const html = renderMarkdown('<script>alert(1)</script> [x](javascript:alert(1)) <img src=x onerror=alert(1)>');
    expect(html).not.toMatch(/<script|<img|href="javascript/i);
    expect(html).toContain('&lt;script&gt;');
  });
  it('does not mangle underscores inside link URLs', () => {
    expect(renderMarkdown('[a](https://x.com/_a_b_)')).toContain('href="https://x.com/_a_b_"');
  });
});
