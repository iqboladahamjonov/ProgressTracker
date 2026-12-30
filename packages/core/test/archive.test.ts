import { describe, expect, it } from 'vitest';
import {
  allBarsFocus,
  archiveBar,
  barStats,
  createBar,
  dayKey,
  emptyDoc,
  lastUsedPomodoro,
  migrate,
  pausePomodoro,
  restoreBar,
  startPomodoro,
  startTimer,
  todayFocusMs,
  valueAt,
  type Bar,
  type Doc,
} from '../src';

const MIN = 60_000;
const at = (h: number, m = 0, day = 15) => new Date(2026, 5, day, h, m).getTime();
const find = (d: Doc, k: string) => d.bars.find((b) => b.key === k)!;

describe('archive', () => {
  it('archiving a running Pomodoro credits focus so far and stops it', () => {
    const p = createBar({ type: 'pomodoro', name: 'P', pomodoro: { dailyGoalMinutes: 60 } }, at(8), 0);
    let d: Doc = { ...emptyDoc(), bars: [p] };
    d = startPomodoro(d, p.key, at(9)).doc;
    d = archiveBar(d, p.key, at(9, 10));
    const b = find(d, p.key);
    expect(b.archivedAt).toBe(at(9, 10));
    expect(b.pomodoro!.state.status).toBe('paused');
    expect(b.running).toBe(false);
    expect(todayFocusMs(d, p.key, at(12))).toBe(10 * MIN);
    expect(lastUsedPomodoro(d)).toBeNull();
  });

  it('archiving a running timer banks its time', () => {
    const t = startTimer(createBar({ type: 'timer', name: 'T' }, at(8)), at(9));
    const d = archiveBar({ ...emptyDoc(), bars: [t] }, t.key, at(9, 30));
    const b = find(d, t.key);
    expect(b.running).toBe(false);
    expect(b.current).toBe(30 * MIN);
    expect(valueAt(b, at(12))).toBe(30 * MIN);
  });

  it('restore keeps history, position and the paused state', () => {
    const a = createBar({ type: 'counter', name: 'A' }, at(8), 0);
    const p = createBar({ type: 'pomodoro', name: 'P' }, at(8), 1);
    const c = createBar({ type: 'counter', name: 'C' }, at(8), 2);
    let d: Doc = { ...emptyDoc(), bars: [a, p, c] };
    d = pausePomodoro(startPomodoro(d, p.key, at(9)).doc, p.key, at(9, 20)).doc;
    d = restoreBar(archiveBar(d, p.key, at(10)), p.key, at(11));
    const b = find(d, p.key);
    expect('archivedAt' in b).toBe(false);
    expect(b.order).toBe(1);
    expect(b.pomodoro!.state.status).toBe('paused');
    expect(todayFocusMs(d, p.key, at(12))).toBe(20 * MIN);
  });

  it('an archived link target is not credited, and is again after restore', () => {
    const t = createBar({ type: 'timer', name: 'Thesis' }, at(8), 0);
    const p = createBar({ type: 'pomodoro', name: 'P', pomodoro: { linkedBarKeys: [t.key], dailyGoalMinutes: 120 } }, at(8), 1);
    let d: Doc = archiveBar({ ...emptyDoc(), bars: [t, p] }, t.key, at(8, 30));
    d = pausePomodoro(startPomodoro(d, p.key, at(9)).doc, p.key, at(9, 10)).doc;
    expect(find(d, t.key).current).toBe(0);
    expect(find(d, p.key).pomodoro!.config.linkedBarKeys).toEqual([t.key]);
    d = restoreBar(d, t.key, at(9, 30));
    d = pausePomodoro(startPomodoro(d, p.key, at(10)).doc, p.key, at(10, 10)).doc;
    expect(find(d, t.key).current).toBe(10 * MIN);
  });

  it('keeps archivedAt on load, drops invalid values, and loads 1.1.0 bars as active', () => {
    const base = createBar({ type: 'counter', name: 'C' }, at(8));
    const bars: Bar[] = [
      { ...base, key: 'a', archivedAt: at(9) },
      { ...base, key: 'b', archivedAt: -1 },
      { ...base, key: 'c' },
    ];
    const loaded = migrate({ ...emptyDoc(), bars: [...bars, { ...base, key: 'd', archivedAt: 'x' }] }, at(10)).bars;
    expect(loaded.find((b) => b.key === 'a')!.archivedAt).toBe(at(9));
    for (const k of ['b', 'c', 'd']) expect('archivedAt' in loaded.find((b) => b.key === k)!).toBe(false);
  });
});

describe('30-day stats', () => {
  function withHistory(entries: Array<[number, number, number, number]>, goalMin = 60): { doc: Doc; key: string } {
    // entries: [days ago, focus min, pomodoros, goal min]
    const p = createBar({ type: 'pomodoro', name: 'P', pomodoro: { dailyGoalMinutes: goalMin } }, at(8), 0);
    const log: Doc['focusLog'] = { [p.key]: {} };
    for (const [ago, focus, pomos, goal] of entries) {
      log[p.key]![dayKey(at(12, 0, 15 - ago))] = { focusMs: focus * MIN, pomodoros: pomos, goalMs: goal * MIN };
    }
    return { doc: { ...emptyDoc(), bars: [p], focusLog: log }, key: p.key };
  }

  it('covers today plus the 29 days before it', () => {
    const { doc, key } = withHistory([
      [0, 10, 1, 60],
      [29, 20, 1, 60],
      [30, 40, 2, 60],
    ]);
    const s = barStats(doc, key, at(18));
    expect(s.last30Ms).toBe(30 * MIN);
    expect(s.pomodoros30).toBe(2);
    expect(s.daily30).toHaveLength(30);
    expect(s.daily30[0]!.day).toBe(dayKey(at(12, 0, 15 - 29)));
    expect(s.daily30[29]!.day).toBe(dayKey(at(18)));
    expect(s.avg30Ms).toBe(MIN);
    expect(s.last7Ms).toBe(10 * MIN);
  });

  it('counts goal-met days with the goal that applied on each day', () => {
    const { doc, key } = withHistory(
      [
        [0, 30, 1, 30], // today: current goal 30 → met
        [1, 45, 2, 60], // goal was 60 → not met
        [2, 45, 2, 40], // goal was 40 → met
        [3, 0, 0, 60],
      ],
      30,
    );
    const s = barStats(doc, key, at(18));
    expect(s.goalMetDays30).toBe(2);
    expect(s.daily30.filter((d) => d.met).map((d) => d.day)).toEqual([dayKey(at(12, 0, 13)), dayKey(at(12, 0, 15))]);
    expect(s.streak).toBe(1);
  });

  it('all-bars totals include archived bars only when asked', () => {
    const a = withHistory([[0, 20, 1, 60], [10, 40, 1, 60]]);
    const b = withHistory([[0, 15, 1, 60], [20, 30, 1, 60]]);
    let d: Doc = { ...emptyDoc(), bars: [a.doc.bars[0]!, { ...b.doc.bars[0]!, order: 1 }], focusLog: { ...a.doc.focusLog, ...b.doc.focusLog } };
    d = archiveBar(d, b.key, at(9));
    expect(allBarsFocus(d, at(18))).toEqual({ todayMs: 20 * MIN, last7Ms: 20 * MIN, last30Ms: 60 * MIN });
    expect(allBarsFocus(d, at(18), { includeArchived: true })).toEqual({ todayMs: 35 * MIN, last7Ms: 35 * MIN, last30Ms: 105 * MIN });
  });
});
