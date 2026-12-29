import { describe, expect, it } from 'vitest';
import {
  adjustPhase,
  advancePomodoro,
  allBarsFocus,
  barStats,
  configurePomodoro,
  createBar,
  dayKey,
  DEFAULT_POMODORO_CONFIG,
  dropFocusLog,
  emptyDoc,
  lastUsedPomodoro,
  mergeDocs,
  migrate,
  parseDoc,
  pausePomodoro,
  phaseRemaining,
  plan,
  planTotals,
  resetPomodoro,
  serializeDoc,
  skipPhase,
  startPomodoro,
  todayFocusMs,
  validateConfig,
  type Doc,
  type PomodoroConfig,
} from '../src';

const MIN = 60_000;
const cfg = DEFAULT_POMODORO_CONFIG;
const fmt = (segs: ReturnType<typeof plan>) =>
  segs.map((s) => ({ focus: 'F', short: 'S', long: 'L' })[s.kind] + s.ms / MIN).join(' ');

// Local-time anchor so day boundaries are deterministic in any time zone.
const at = (h: number, m = 0, day = 15) => new Date(2026, 5, day, h, m).getTime();

function docWith(config: Partial<PomodoroConfig> = {}, now = at(9)): { doc: Doc; key: string } {
  const bar = createBar({ type: 'pomodoro', name: 'Writing', pomodoro: config }, now, 0);
  return { doc: { ...emptyDoc(), bars: [bar] }, key: bar.key };
}
const state = (doc: Doc, key: string) => doc.bars.find((b) => b.key === key)!.pomodoro!.state;

describe('planner', () => {
  it('two-hour goal', () => {
    const p = plan(120, cfg);
    expect(fmt(p)).toBe('F25 S5 F25 S5 F25 S5 F25 L15 F20');
    expect(planTotals(p)).toEqual({ focusMs: 120 * MIN, totalMs: 150 * MIN, focusBlocks: 5 });
  });
  it('small remainder merged, no trailing break', () => {
    expect(fmt(plan(102, cfg))).toBe('F25 S5 F25 S5 F25 S5 F27');
  });
  it('goal shorter than one block', () => {
    expect(fmt(plan(20, cfg))).toBe('F20');
  });
  it('resumes the remaining goal', () => {
    expect(fmt(plan(70, cfg))).toBe('F25 S5 F25 S5 F20');
  });
  it('long-break interval is configurable', () => {
    expect(fmt(plan(100, { ...cfg, longBreakEvery: 2 }))).toBe('F25 S5 F25 L15 F25 S5 F25');
  });
  it('empty for no goal', () => {
    expect(plan(0, cfg)).toEqual([]);
  });
  it('validates configuration', () => {
    expect(validateConfig({ ...cfg, dailyGoalMinutes: 0, focusMin: 0.5 })).toMatchObject({
      dailyGoalMinutes: expect.any(String),
      focusMin: expect.any(String),
    });
    expect(validateConfig(cfg)).toEqual({});
  });
  it('defaults: 25/5/15 every 4, Microwave timer / Race start beeps', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120 });
    const p = doc.bars[0]!.pomodoro!;
    expect(p.config).toMatchObject({ focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longBreakEvery: 4 });
    expect(p.config.focusEndSound).toBe('microwave-timer');
    expect(p.config.breakEndSound).toBe('race-start-beeps');
    expect(state(doc, key).status).toBe('idle');
  });
});

describe('state machine', () => {
  it('restart recovery after 40 min with auto-start on', () => {
    const { doc, key } = docWith({ autoStartBreaks: true, autoStartFocus: true });
    const started = startPomodoro(doc, key, at(9)).doc;
    const { doc: later, transitions } = advancePomodoro(started, key, at(9, 40));
    const st = state(later, key);
    expect(st.index).toBe(2); // F25, S5 done → second F25
    expect(st.status).toBe('running');
    expect(phaseRemaining(st, at(9, 40))).toBe(15 * MIN);
    expect(st.completedFocusMs).toBe(25 * MIN);
    expect(todayFocusMs(later, key, at(9, 40))).toBe(35 * MIN);
    expect(transitions.filter((t) => t.type === 'phase-end')).toHaveLength(2);
  });

  it('waits without auto-start focus', () => {
    const { doc, key } = docWith({ autoStartBreaks: true, autoStartFocus: false });
    const s = advancePomodoro(startPomodoro(doc, key, at(9)).doc, key, at(10)).doc;
    expect(state(s, key)).toMatchObject({ index: 2, status: 'waiting', phaseStartedAt: null });
    const resumed = startPomodoro(s, key, at(10, 5)).doc;
    expect(state(resumed, key)).toMatchObject({ status: 'running', phaseStartedAt: at(10, 5) });
  });

  it('pauses do not count', () => {
    const { doc, key } = docWith();
    let d = startPomodoro(doc, key, at(9)).doc;
    d = pausePomodoro(d, key, at(9, 10)).doc;
    d = startPomodoro(d, key, at(9, 20)).doc; // 10 min paused
    expect(todayFocusMs(d, key, at(9, 25))).toBe(15 * MIN);
    expect(phaseRemaining(state(d, key), at(9, 25))).toBe(10 * MIN);
  });

  it('skip focus credits the partial time and moves to the break', () => {
    const { doc, key } = docWith({ autoStartBreaks: true });
    const d = skipPhase(startPomodoro(doc, key, at(9)).doc, key, at(9, 12)).doc;
    expect(todayFocusMs(d, key, at(9, 12))).toBe(12 * MIN);
    expect(state(d, key)).toMatchObject({ index: 1, status: 'running', phaseStartedAt: at(9, 12) });
  });

  it('skip waits for the next phase when auto-start is off', () => {
    const { doc, key } = docWith({ autoStartBreaks: false });
    const d = skipPhase(startPomodoro(doc, key, at(9)).doc, key, at(9, 3)).doc;
    expect(state(d, key).status).toBe('waiting');
  });

  it('+1 min extends a break; −1 never goes below elapsed', () => {
    const { doc, key } = docWith({ autoStartBreaks: true });
    let d = advancePomodoro(startPomodoro(doc, key, at(9)).doc, key, at(9, 26)).doc; // 1 min into S5
    d = adjustPhase(d, key, 1, at(9, 26)).doc;
    const st = state(d, key);
    expect(st.plan[1]!.ms).toBe(6 * MIN);
    expect(planTotals(st.plan).totalMs).toBe(151 * MIN);
    for (let i = 0; i < 10; i++) d = adjustPhase(d, key, -1, at(9, 26)).doc;
    expect(state(d, key).plan[1]!.ms).toBe(MIN);
  });

  it('reset rebuilds from the remaining goal and keeps credited focus', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120 });
    const d = resetPomodoro(startPomodoro(doc, key, at(9)).doc, key, at(9, 50)).doc;
    // F25 ended 9:25, S5 auto-started and ended 9:30, then waiting for focus.
    const st = state(d, key);
    expect(st.status).toBe('idle');
    expect(todayFocusMs(d, key, at(9, 50))).toBe(25 * MIN);
    expect(fmt(st.plan)).toBe(fmt(plan(95, cfg)));
  });

  it('plans the remaining goal on start, and an extra block when the goal is met', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120, autoStartFocus: true });
    const d50 = pausePomodoro(startPomodoro(doc, key, at(8)).doc, key, at(8, 55)).doc; // F25 S5 F25 → 50 min
    const fresh = resetPomodoro(d50, key, at(9)).doc;
    const started = startPomodoro(fresh, key, at(9)).doc;
    expect(fmt(state(started, key).plan)).toBe('F25 S5 F25 S5 F20');

    const met = configurePomodoro(started, key, { ...cfg, dailyGoalMinutes: 30, autoStartFocus: true }, at(9)).doc;
    const idle = resetPomodoro(met, key, at(9)).doc;
    const extra = startPomodoro(idle, key, at(9, 1)).doc;
    expect(fmt(state(extra, key).plan)).toBe('F25');
  });

  it('plan completes and reports total focus', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 20 });
    const r = advancePomodoro(startPomodoro(doc, key, at(9)).doc, key, at(9, 30));
    expect(state(r.doc, key).status).toBe('complete');
    expect(r.transitions.map((t) => t.type)).toEqual(['phase-end', 'plan-complete', 'goal-met']);
  });

  it('keyboard commands target the most recently used bar', () => {
    const a = createBar({ type: 'pomodoro', name: 'A' }, at(8), 0);
    const b = createBar({ type: 'pomodoro', name: 'B' }, at(8), 1);
    const doc = { ...emptyDoc(), bars: [a, b] };
    expect(lastUsedPomodoro(startPomodoro(doc, b.key, at(9)).doc)?.name).toBe('B');
  });
});

describe('focus ledger', () => {
  it('splits a phase across local midnight', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 25, autoStartBreaks: true });
    const d = advancePomodoro(startPomodoro(doc, key, at(23, 50)).doc, key, at(0, 30, 16)).doc;
    expect(d.focusLog[key]?.[dayKey(at(12))]?.focusMs).toBe(10 * MIN);
    expect(d.focusLog[key]?.[dayKey(at(12, 0, 16))]?.focusMs).toBe(15 * MIN);
  });

  it('bars stay independent', () => {
    const w = createBar({ type: 'pomodoro', name: 'Writing', pomodoro: { dailyGoalMinutes: 120 } }, at(8), 0);
    const r = createBar({ type: 'pomodoro', name: 'Reading', pomodoro: { dailyGoalMinutes: 60 } }, at(8), 1);
    let d: Doc = { ...emptyDoc(), bars: [w, r] };
    d = pausePomodoro(startPomodoro(d, w.key, at(9)).doc, w.key, at(9, 50)).doc;
    d = pausePomodoro(startPomodoro(d, r.key, at(10)).doc, r.key, at(10, 40)).doc;
    const ws = barStats(d, w.key, at(11));
    const rs = barStats(d, r.key, at(11));
    // Writing: F25 ended 9:25, S5 9:30, then waiting (autoStartFocus off) → 25 min.
    expect(ws.todayMs).toBe(25 * MIN);
    expect(rs.todayMs).toBe(25 * MIN);
    expect(allBarsFocus(d, at(11)).todayMs).toBe(50 * MIN);
  });

  it('goal edited mid-day rebuilds the remaining plan', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120, autoStartFocus: true, autoStartBreaks: true });
    let d = startPomodoro(doc, key, at(9)).doc;
    d = pausePomodoro(d, key, at(10, 5)).doc; // F25 S5 F25 S5 then 5 min of F → 55 min focus
    d = resetPomodoro(d, key, at(10, 5)).doc;
    expect(todayFocusMs(d, key, at(10, 5))).toBe(55 * MIN);
    d = configurePomodoro(d, key, { ...cfg, dailyGoalMinutes: 85 }, at(10, 6)).doc;
    expect(planTotals(state(d, key).plan).focusMs).toBe(30 * MIN);
    expect(barStats(d, key, at(10, 6)).goalMs).toBe(85 * MIN);
  });

  it('streaks increment, do not break on an unfinished today, and reset after a missed day', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 25 });
    const day = (n: number) => dayKey(at(12, 0, n));
    const withLog = (days: number[]): Doc => ({
      ...doc,
      focusLog: { [key]: Object.fromEntries(days.map((n) => [day(n), { focusMs: 25 * MIN, pomodoros: 1, goalMs: 25 * MIN }])) },
    });
    expect(barStats(withLog([12, 13, 14]), key, at(9, 0, 15)).streak).toBe(3); // today not done yet
    expect(barStats(withLog([12, 13, 14, 15]), key, at(20, 0, 15)).streak).toBe(4);
    expect(barStats(withLog([11, 12, 14]), key, at(9, 0, 16)).streak).toBe(0); // missed the 15th
    expect(barStats(withLog([10, 11, 12, 14]), key, at(9, 0, 15)).bestStreak).toBe(3);
  });

  it('links focus to a timer or counter bar', () => {
    const timer = createBar({ type: 'timer', name: 'Dissertation Writing' }, at(8), 1);
    const counter = createBar({ type: 'counter', name: 'Sessions' }, at(8), 2);
    const p1 = createBar({ type: 'pomodoro', name: 'P', pomodoro: { linkedBarKeys: [timer.key] } }, at(8), 0);
    let d: Doc = { ...emptyDoc(), bars: [p1, timer, counter] };
    d = advancePomodoro(startPomodoro(d, p1.key, at(9)).doc, p1.key, at(9, 26)).doc;
    expect(d.bars.find((b) => b.key === timer.key)!.current).toBe(1_500_000);
    const p2 = createBar({ type: 'pomodoro', name: 'Q', pomodoro: { linkedBarKeys: [counter.key] } }, at(8), 3);
    d = { ...d, bars: [...d.bars, p2] };
    d = advancePomodoro(startPomodoro(d, p2.key, at(9)).doc, p2.key, at(9, 26)).doc;
    expect(d.bars.find((b) => b.key === counter.key)!.current).toBe(1);
  });

  it('links to several bars at once, including partial focus on pause', () => {
    const t1 = createBar({ type: 'timer', name: 'Pomo' }, at(8), 1);
    const t2 = createBar({ type: 'timer', name: 'Thesis' }, at(8), 2);
    const c1 = createBar({ type: 'counter', name: 'Pomo count' }, at(8), 3);
    const p = createBar({ type: 'pomodoro', name: 'P', pomodoro: { linkedBarKeys: [t1.key, t2.key, c1.key] } }, at(8), 0);
    let d: Doc = { ...emptyDoc(), bars: [p, t1, t2, c1] };
    d = advancePomodoro(startPomodoro(d, p.key, at(9)).doc, p.key, at(9, 26)).doc; // one full block
    d = pausePomodoro(startPomodoro(d, p.key, at(9, 30)).doc, p.key, at(9, 40)).doc; // 10 min partial
    const cur = (k: string) => d.bars.find((b) => b.key === k)!.current;
    expect(cur(t1.key)).toBe(35 * MIN);
    expect(cur(t2.key)).toBe(35 * MIN);
    expect(cur(c1.key)).toBe(1); // counters count completed blocks only
  });

  it('migrates the earlier single linkedBarKey into the list', () => {
    const bar = { type: 'pomodoro', key: 'p', name: 'P', pomodoro: { config: { linkedBarKey: 'tm' } } };
    expect(migrate({ schemaVersion: 2, bars: [bar] }).bars[0]!.pomodoro!.config.linkedBarKeys).toEqual(['tm']);
    const multi = { ...bar, pomodoro: { config: { linkedBarKeys: ['a', 'a', 'b', 3] } } };
    expect(migrate({ schemaVersion: 2, bars: [multi] }).bars[0]!.pomodoro!.config.linkedBarKeys).toEqual(['a', 'b']);
  });

  it('trims entries older than 90 days and drops a deleted bar\'s history', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 25 });
    const old = { ...doc, focusLog: { [key]: { '2020-01-01': { focusMs: 1, pomodoros: 0, goalMs: 1 } } } };
    const d = pausePomodoro(startPomodoro(old, key, at(9)).doc, key, at(9, 5)).doc;
    expect(Object.keys(d.focusLog[key]!)).toEqual([dayKey(at(9))]);
    expect(dropFocusLog(d, key).focusLog).toEqual({});
  });

  it('export/import round trip includes the log; merge keeps the larger total', () => {
    const { doc, key } = docWith();
    const d = pausePomodoro(startPomodoro(doc, key, at(9)).doc, key, at(9, 10)).doc;
    expect(parseDoc(serializeDoc(d))).toEqual(d);
    const merged = mergeDocs(doc, d);
    expect(merged.focusLog[key]?.[dayKey(at(9))]?.focusMs).toBe(10 * MIN);
  });

  it('migrates v1 documents by adding an empty log', () => {
    const v1 = { schemaVersion: 1, bars: [{ type: 'counter', name: 'c', key: 'k' }] };
    expect(migrate(v1).focusLog).toEqual({});
    expect(migrate(v1).schemaVersion).toBe(3);
  });
});
