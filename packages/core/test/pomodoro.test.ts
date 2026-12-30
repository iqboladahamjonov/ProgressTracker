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
  dayEntry,
  dropFocusLog,
  emptyDoc,
  lastUsedPomodoro,
  mergeDocs,
  migrate,
  parseDoc,
  pausePomodoro,
  phaseEndsAt,
  phaseRemaining,
  plan,
  planTotals,
  putHistory,
  resetPomodoro,
  serializeDoc,
  shouldRing,
  skipPhase,
  startPomodoro,
  takeHistory,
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

  it('reset rebuilds the whole session and keeps credited focus', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120 });
    const d = resetPomodoro(startPomodoro(doc, key, at(9)).doc, key, at(9, 50)).doc;
    // F25 ended 9:25, S5 auto-started and ended 9:30, then waiting for focus.
    const st = state(d, key);
    expect(st.status).toBe('idle');
    expect(todayFocusMs(d, key, at(9, 50))).toBe(25 * MIN);
    expect(fmt(st.plan)).toBe('F25 S5 F25 S5 F25 S5 F25 L15 F20');
  });

  it('earlier focus today does not shorten a new session', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120, autoStartFocus: true });
    const d50 = pausePomodoro(startPomodoro(doc, key, at(8)).doc, key, at(8, 55)).doc; // F25 S5 F25 → 50 min
    const started = startPomodoro(resetPomodoro(d50, key, at(9)).doc, key, at(9)).doc;
    expect(todayFocusMs(started, key, at(9))).toBe(50 * MIN);
    expect(fmt(state(started, key).plan)).toBe('F25 S5 F25 S5 F25 S5 F25 L15 F20');
  });

  it('reset after the goal is met restores the defined session (reported case)', () => {
    // 1-hour-focused: 60 min at 30/5/15/4, already 94 min of focus today.
    const { doc, key } = docWith({ dailyGoalMinutes: 60, focusMin: 30, shortBreakMin: 5, longBreakMin: 15, longBreakEvery: 4 });
    const busy: Doc = { ...doc, focusLog: { [key]: { [dayKey(at(9))]: { focusMs: 94 * MIN, pomodoros: 4, goalMs: 60 * MIN } } } };
    const reset = resetPomodoro(busy, key, at(11)).doc;
    expect(state(reset, key).status).toBe('idle');
    expect(fmt(state(reset, key).plan)).toBe('F30 S5 F30');
    const started = startPomodoro(reset, key, at(11, 1)).doc;
    expect(fmt(state(started, key).plan)).toBe('F30 S5 F30');
    expect(state(started, key).status).toBe('running');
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

  it('goal edited while idle plans the whole new goal', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120, autoStartFocus: true, autoStartBreaks: true });
    let d = startPomodoro(doc, key, at(9)).doc;
    d = pausePomodoro(d, key, at(10, 5)).doc; // F25 S5 F25 S5 then 5 min of F → 55 min focus
    d = resetPomodoro(d, key, at(10, 5)).doc;
    expect(todayFocusMs(d, key, at(10, 5))).toBe(55 * MIN);
    d = configurePomodoro(d, key, { ...cfg, dailyGoalMinutes: 85 }, at(10, 6)).doc;
    expect(planTotals(state(d, key).plan).focusMs).toBe(85 * MIN);
    expect(barStats(d, key, at(10, 6)).goalMs).toBe(85 * MIN);
  });

  it('goal edited mid-session rebuilds the rest of the session', () => {
    // 2:00 goal, 1:00 done in this session (F25 S5 F25 S5 F10 skipped), now in the break.
    const c = { dailyGoalMinutes: 120, autoStartFocus: true, autoStartBreaks: true };
    const { doc, key } = docWith(c);
    let d = startPomodoro(doc, key, at(9)).doc; // F25 9:00–9:25, S5, F25 9:30–9:55, S5 9:55–10:00, F25 from 10:00
    d = skipPhase(d, key, at(10, 10)).doc; // 10 min of the third block → 60 min, short break starts
    expect(state(d, key).completedFocusMs).toBe(60 * MIN);
    d = configurePomodoro(d, key, { ...cfg, ...c, dailyGoalMinutes: 90 }, at(10, 11)).doc;
    const st = state(d, key);
    expect(st.plan[st.index]!.kind).toBe('short'); // the current break is kept
    expect(planTotals(st.plan.slice(st.index + 1)).focusMs).toBe(30 * MIN);
    expect(barStats(d, key, at(10, 11)).goalMs).toBe(90 * MIN);
  });

  it('goal edited mid-session ignores focus from earlier sessions today', () => {
    const c = { dailyGoalMinutes: 60, focusMin: 30, autoStartFocus: true, autoStartBreaks: true };
    const { doc, key } = docWith(c);
    const earlier: Doc = { ...doc, focusLog: { [key]: { [dayKey(at(9))]: { focusMs: 60 * MIN, pomodoros: 2, goalMs: 60 * MIN } } } };
    let d = startPomodoro(earlier, key, at(14)).doc; // F30 14:00–14:30, then S5
    d = advancePomodoro(d, key, at(14, 31)).doc;
    expect(state(d, key).completedFocusMs).toBe(30 * MIN);
    d = configurePomodoro(d, key, { ...cfg, ...c, dailyGoalMinutes: 90 }, at(14, 31)).doc;
    const st = state(d, key);
    expect(planTotals(st.plan.slice(st.index + 1)).focusMs).toBe(60 * MIN); // 90 − 30 done in this session
    expect(todayFocusMs(d, key, at(14, 31))).toBe(90 * MIN);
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
    expect(parseDoc(serializeDoc(d), at(9, 10))).toEqual(d);
    const merged = mergeDocs(doc, d);
    expect(merged.focusLog[key]?.[dayKey(at(9))]?.focusMs).toBe(10 * MIN);
  });

  it('migrates v1 documents by adding an empty log', () => {
    const v1 = { schemaVersion: 1, bars: [{ type: 'counter', name: 'c', key: 'k' }] };
    expect(migrate(v1).focusLog).toEqual({});
    expect(migrate(v1).schemaVersion).toBe(3);
  });
});

describe('controlling device', () => {
  const A = 'aaaaaaaaaaaa';
  const B = 'bbbbbbbbbbbb';
  const ctl = (d: Doc, key: string) => d.bars.find((b) => b.key === key)!.pomodoro!.controlledBy;

  it('user actions record the device; time-driven advances do not change it', () => {
    const { doc, key } = docWith({ autoStartBreaks: true });
    let d = startPomodoro(doc, key, at(9), A).doc;
    expect(ctl(d, key)).toBe(A);
    d = advancePomodoro(d, key, at(9, 26), B).doc;
    expect(ctl(d, key)).toBe(A);
    d = skipPhase(d, key, at(9, 27), B).doc;
    expect(ctl(d, key)).toBe(B);
  });

  it('only the controller rings; bars without one ring everywhere; a silent controller expires after a day', () => {
    const { doc, key } = docWith();
    expect(shouldRing(doc.bars[0]!, A, at(9))).toBe(true); // 1.1.0 data
    const d = startPomodoro(doc, key, at(9), A).doc;
    const bar = d.bars.find((b) => b.key === key)!;
    expect(shouldRing(bar, A, at(9, 25))).toBe(true);
    expect(shouldRing(bar, B, at(9, 25))).toBe(false);
    expect(shouldRing(bar, B, at(9, 0, 16) + 60_000)).toBe(true);
  });

  it('keeps controlledBy through export and import, drops invalid values', () => {
    const { doc, key } = docWith();
    const d = startPomodoro(doc, key, at(9), A).doc;
    expect(ctl(parseDoc(serializeDoc(d), at(9)), key)).toBe(A);
    const bad = JSON.parse(serializeDoc(d)) as Doc;
    (bad.bars[0]!.pomodoro as { controlledBy?: unknown }).controlledBy = 42;
    expect(ctl(migrate(bad, at(9)), key)).toBeUndefined();
  });

  it('reported Skip sequence: no break end is left after skipping the break', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 60, focusMin: 30, autoStartBreaks: true, autoStartFocus: false });
    let d = startPomodoro(doc, key, at(9), A).doc;
    const ended = advancePomodoro(d, key, at(9, 30), A);
    expect(ended.transitions[0]).toMatchObject({ type: 'phase-end', ended: 'focus', autoStarted: true });
    d = skipPhase(ended.doc, key, at(9, 31), A).doc; // skip the 5-minute break
    expect(state(d, key).status).toBe('waiting');
    d = startPomodoro(d, key, at(9, 31, 15), A).doc;
    expect(phaseEndsAt(state(d, key))).toBe(at(10, 1, 15));
    // At the old break end nothing happens: no transition, so no sound.
    expect(advancePomodoro(d, key, at(9, 35), A).transitions).toEqual([]);
  });
});

describe('focus history per device', () => {
  const A = 'aaaaaaaaaaaa';
  const B = 'bbbbbbbbbbbb';
  const today = dayKey(at(9));

  it('each device records its own focus and the totals add up', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120 });
    const onA = pausePomodoro(startPomodoro(doc, key, at(9), A).doc, key, at(9, 30), A).doc; // 25 + (S5) → 25 min
    const onB = pausePomodoro(startPomodoro(doc, key, at(14), B).doc, key, at(14, 20), B).doc; // 20 min
    expect(onA.deviceLogs[A]?.[key]?.[today]?.focusMs).toBe(25 * MIN);
    expect(onA.focusLog).toEqual({});
    const ab = mergeDocs(onA, onB, at(15));
    const ba = mergeDocs(onB, onA, at(15));
    expect(dayEntry(ab, key, today)?.focusMs).toBe(45 * MIN);
    expect(dayEntry(ba, key, today)?.focusMs).toBe(45 * MIN);
    expect(dayEntry(mergeDocs(ab, ba, at(15)), key, today)?.focusMs).toBe(45 * MIN); // repeated merges are stable
    expect(barStats(ab, key, at(15)).pomodorosToday).toBe(1);
  });

  it('legacy history and device parts add', () => {
    const { doc, key } = docWith({ dailyGoalMinutes: 120 });
    const old: Doc = { ...doc, focusLog: { [key]: { [today]: { focusMs: 40 * MIN, pomodoros: 1, goalMs: 120 * MIN } } } };
    const d = pausePomodoro(startPomodoro(old, key, at(10), A).doc, key, at(10, 20), A).doc;
    expect(todayFocusMs(d, key, at(10, 20))).toBe(60 * MIN);
    expect(d.focusLog[key]?.[today]?.focusMs).toBe(40 * MIN); // the legacy part is not written
  });

  it('a device that is not the controller does not record time-driven phase ends', () => {
    const { doc, key } = docWith({ autoStartBreaks: true });
    const started = startPomodoro(doc, key, at(9), A).doc;
    const onB = advancePomodoro(started, key, at(9, 26), B).doc; // B's stale copy advances too
    expect(onB.deviceLogs[B]).toBeUndefined();
    const onA = advancePomodoro(started, key, at(9, 26), A).doc;
    expect(dayEntry(mergeDocs(onA, onB, at(10)), key, today)?.focusMs).toBe(25 * MIN); // counted once
  });

  it('bars without a controller keep using the shared history', () => {
    const { doc, key } = docWith({ autoStartBreaks: true });
    const started = startPomodoro(doc, key, at(9)).doc; // no device: legacy
    const onA = advancePomodoro(started, key, at(9, 26), A).doc;
    const onB = advancePomodoro(started, key, at(9, 26), B).doc;
    expect(dayEntry(mergeDocs(onA, onB, at(10)), key, today)?.focusMs).toBe(25 * MIN);
  });

  it('deleting a bar removes every part; Undo restores them; v1.1 documents load unchanged', () => {
    const { doc, key } = docWith();
    let d = pausePomodoro(startPomodoro(doc, key, at(9), A).doc, key, at(9, 10), A).doc;
    d = { ...d, focusLog: { [key]: { [today]: { focusMs: MIN, pomodoros: 0, goalMs: MIN } } } };
    const h = takeHistory(d, key);
    const gone = dropFocusLog(d, key);
    expect(gone.focusLog).toEqual({});
    expect(gone.deviceLogs).toEqual({});
    expect(putHistory(gone, key, h)).toEqual(d);
    const v11 = { schemaVersion: 3, bars: d.bars, focusLog: d.focusLog, tombstones: {} };
    expect(migrate(v11, at(9)).deviceLogs).toEqual({});
  });
});
