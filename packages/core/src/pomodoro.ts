import type { Bar, Doc, FocusLog } from './types';

/* ------------------------------------------------------------------ types */

export type SegmentKind = 'focus' | 'short' | 'long';
export interface Segment {
  kind: SegmentKind;
  ms: number;
}

export type SoundId = 'microwave-timer' | 'race-start-beeps' | 'alarm-clock' | 'heart-monitor' | 'none';

/** Bundled Pixabay sounds (Pixabay Content License); copied into the package at build time. */
export const SOUNDS: ReadonlyArray<{ id: Exclude<SoundId, 'none'>; label: string; file: string }> = [
  { id: 'microwave-timer', label: 'Microwave timer', file: 'sounds/microwave-timer.mp3' },
  { id: 'race-start-beeps', label: 'Race start beeps', file: 'sounds/race-start-beeps.mp3' },
  { id: 'alarm-clock', label: 'Alarm clock', file: 'sounds/alarm-clock.mp3' },
  { id: 'heart-monitor', label: 'Heart monitor', file: 'sounds/heart-monitor.mp3' },
];
export const soundFile = (id: SoundId) => SOUNDS.find((s) => s.id === id)?.file ?? null;

export interface PomodoroConfig {
  dailyGoalMinutes: number;
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  longBreakEvery: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  focusEndSound: SoundId;
  breakEndSound: SoundId;
  /** 0..1 */
  volume: number;
  /** Counter and/or timer bars that also receive credited focus (any number). */
  linkedBarKeys: string[];
}

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  dailyGoalMinutes: 120,
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  longBreakEvery: 4,
  autoStartBreaks: true,
  autoStartFocus: false,
  focusEndSound: 'microwave-timer',
  breakEndSound: 'race-start-beeps',
  volume: 0.8,
  linkedBarKeys: [],
};

export type PomodoroStatus = 'idle' | 'running' | 'paused' | 'waiting' | 'complete';

export interface PomodoroState {
  plan: Segment[];
  index: number;
  status: PomodoroStatus;
  /** Start of the current uninterrupted run of the current phase (only while running). */
  phaseStartedAt: number | null;
  /** Time already spent in the current phase before the current run. */
  pausedElapsedMs: number;
  /** Focus completed in this session (plan). */
  completedFocusMs: number;
}

export interface PomodoroData {
  config: PomodoroConfig;
  state: PomodoroState;
  /** Last user interaction; keyboard commands act on the most recently used bar. */
  lastUsedAt: number;
}

export type Transition =
  | { type: 'phase-end'; barKey: string; ended: SegmentKind; next: Segment | null; nextIndex: number; at: number; autoStarted: boolean }
  | { type: 'plan-complete'; barKey: string; focusMs: number; at: number }
  | { type: 'goal-met'; barKey: string; day: string; at: number };

const MIN = 60_000;
const DAY_KEEP = 90;

/* --------------------------------------------------------------- planner */

/**
 * Split `remainingMin` of focus into blocks of `focusMin`. A remainder ≥ 5 min becomes a final
 * block; a smaller one is added to the last block. Breaks go between blocks: a long break after
 * every `longBreakEvery`-th block, otherwise a short one. No trailing break.
 * `priorBlocks` continues long-break counting; `leadingBreak` prepends the break that follows
 * an already-running focus block.
 */
export function plan(
  remainingMin: number,
  cfg: Pick<PomodoroConfig, 'focusMin' | 'shortBreakMin' | 'longBreakMin' | 'longBreakEvery'>,
  priorBlocks = 0,
  leadingBreak = false,
): Segment[] {
  const goal = Math.max(0, Math.round(remainingMin));
  if (goal <= 0 || cfg.focusMin <= 0) return [];
  const n = Math.floor(goal / cfg.focusMin);
  const rem = goal - n * cfg.focusMin;
  const blocks: number[] = Array.from({ length: n }, () => cfg.focusMin);
  if (rem >= 5 || blocks.length === 0) blocks.push(rem);
  else if (rem > 0) blocks[blocks.length - 1]! += rem;

  const brk = (count: number): Segment =>
    count % Math.max(1, cfg.longBreakEvery) === 0
      ? { kind: 'long', ms: cfg.longBreakMin * MIN }
      : { kind: 'short', ms: cfg.shortBreakMin * MIN };

  const out: Segment[] = [];
  if (leadingBreak && priorBlocks > 0) out.push(brk(priorBlocks));
  blocks.forEach((m, i) => {
    out.push({ kind: 'focus', ms: m * MIN });
    if (i < blocks.length - 1) out.push(brk(priorBlocks + i + 1));
  });
  return out;
}

export function planTotals(segments: Segment[]): { focusMs: number; totalMs: number; focusBlocks: number } {
  let focusMs = 0;
  let totalMs = 0;
  let focusBlocks = 0;
  for (const s of segments) {
    totalMs += s.ms;
    if (s.kind === 'focus') {
      focusMs += s.ms;
      focusBlocks++;
    }
  }
  return { focusMs, totalMs, focusBlocks };
}

export function validateConfig(cfg: PomodoroConfig): Partial<Record<keyof PomodoroConfig, string>> {
  const e: Partial<Record<keyof PomodoroConfig, string>> = {};
  const posInt = (v: number) => Number.isFinite(v) && v >= 1;
  if (!posInt(cfg.dailyGoalMinutes)) e.dailyGoalMinutes = 'The daily goal must be at least 1 minute.';
  if (!posInt(cfg.focusMin)) e.focusMin = 'Focus must be at least 1 minute.';
  if (!posInt(cfg.shortBreakMin)) e.shortBreakMin = 'Short break must be at least 1 minute.';
  if (!posInt(cfg.longBreakMin)) e.longBreakMin = 'Long break must be at least 1 minute.';
  if (!posInt(cfg.longBreakEvery)) e.longBreakEvery = 'Long break interval must be at least 1.';
  if (!(cfg.volume >= 0 && cfg.volume <= 1)) e.volume = 'Volume must be between 0 and 1.';
  return e;
}

export function newPomodoroData(config: PomodoroConfig, now: number): PomodoroData {
  return {
    config,
    state: { plan: plan(config.dailyGoalMinutes, config), index: 0, status: 'idle', phaseStartedAt: null, pausedElapsedMs: 0, completedFocusMs: 0 },
    lastUsedAt: now,
  };
}

/* ------------------------------------------------------------- the ledger */

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date key, YYYY-MM-DD. */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
function nextMidnight(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}
function addDays(ms: number, days: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12).getTime();
}

function trim(days: FocusLog[string], now: number): FocusLog[string] {
  const oldest = dayKey(addDays(now, -(DAY_KEEP - 1)));
  return Object.fromEntries(Object.entries(days).filter(([k]) => k >= oldest));
}

/** Credit focus time [from, to) to `barKey`, split at local midnights. */
export function creditFocus(log: FocusLog, barKey: string, from: number, to: number, goalMs: number, now = to): FocusLog {
  if (to <= from) return log;
  const days = { ...(log[barKey] ?? {}) };
  let t = from;
  while (t < to) {
    const end = Math.min(to, nextMidnight(t));
    const k = dayKey(t);
    const prev = days[k] ?? { focusMs: 0, pomodoros: 0, goalMs };
    days[k] = { ...prev, focusMs: prev.focusMs + (end - t), goalMs };
    t = end;
  }
  return { ...log, [barKey]: trim(days, now) };
}

function countPomodoro(log: FocusLog, barKey: string, at: number, goalMs: number): FocusLog {
  const days = { ...(log[barKey] ?? {}) };
  const k = dayKey(at);
  const prev = days[k] ?? { focusMs: 0, pomodoros: 0, goalMs };
  days[k] = { ...prev, pomodoros: prev.pomodoros + 1 };
  return { ...log, [barKey]: days };
}

/** Ensure today's entry records the goal that currently applies. */
function stampGoal(log: FocusLog, barKey: string, now: number, goalMs: number): FocusLog {
  const days = { ...(log[barKey] ?? {}) };
  const k = dayKey(now);
  days[k] = { ...(days[k] ?? { focusMs: 0, pomodoros: 0 }), goalMs };
  return { ...log, [barKey]: days };
}

/* --------------------------------------------------------- state machine */

export function phaseElapsed(st: PomodoroState, now: number): number {
  return st.pausedElapsedMs + (st.status === 'running' && st.phaseStartedAt !== null ? Math.max(0, now - st.phaseStartedAt) : 0);
}
export function currentSegment(st: PomodoroState): Segment | null {
  return st.plan[st.index] ?? null;
}
export function phaseRemaining(st: PomodoroState, now: number): number {
  const seg = currentSegment(st);
  return seg ? Math.max(0, seg.ms - phaseElapsed(st, now)) : 0;
}
/** Epoch ms at which the running phase ends, or null. */
export function phaseEndsAt(st: PomodoroState): number | null {
  const seg = currentSegment(st);
  if (st.status !== 'running' || !seg || st.phaseStartedAt === null) return null;
  return st.phaseStartedAt + seg.ms - st.pausedElapsedMs;
}

/** Focus credited today for a bar, plus the in-progress part of a running focus phase. */
export function todayFocusMs(doc: Doc, barKey: string, now: number): number {
  const logged = doc.focusLog[barKey]?.[dayKey(now)]?.focusMs ?? 0;
  const bar = doc.bars.find((b) => b.key === barKey);
  const st = bar?.pomodoro?.state;
  if (!st || st.status !== 'running' || st.phaseStartedAt === null || currentSegment(st)?.kind !== 'focus') return logged;
  return logged + Math.max(0, now - Math.max(st.phaseStartedAt, startOfDay(now)));
}

type Ctx = { doc: Doc; bar: Bar; data: PomodoroData; transitions: Transition[] };

function getCtx(doc: Doc, key: string): Ctx | null {
  const bar = doc.bars.find((b) => b.key === key);
  if (!bar || bar.type !== 'pomodoro' || !bar.pomodoro) return null;
  return { doc, bar, data: bar.pomodoro, transitions: [] };
}

function put(ctx: Ctx, state: PomodoroState, now: number | null, extra: Partial<Doc> = {}): Doc {
  const data: PomodoroData = { ...ctx.data, state, lastUsedAt: now ?? ctx.data.lastUsedAt };
  const bars = (extra.bars ?? ctx.doc.bars).map((b) =>
    b.key === ctx.bar.key ? { ...b, pomodoro: data, running: state.status === 'running', updatedAt: now ?? b.updatedAt } : b,
  );
  return { ...ctx.doc, ...extra, bars };
}

/** Add credited focus to every linked bar: timers + focus time, counters +1 per completed block. */
function creditLinked(bars: Bar[], linkedKeys: readonly string[], ms: number, blocks: number, now: number): Bar[] {
  if (!linkedKeys.length || (ms <= 0 && blocks <= 0)) return bars;
  const linked = new Set(linkedKeys);
  return bars.map((b) => {
    if (!linked.has(b.key)) return b;
    if (b.type === 'timer' && ms > 0) return { ...b, current: b.current + ms, updatedAt: now };
    if (b.type === 'counter' && blocks > 0) return { ...b, current: b.current + blocks, updatedAt: now };
    return b;
  });
}

/** Credit the current run (if it is focus) up to `until`, returning updated log and bars. */
function creditRun(ctx: Ctx, st: PomodoroState, until: number, completedBlock: boolean) {
  let log = ctx.doc.focusLog;
  let bars = ctx.doc.bars;
  const seg = currentSegment(st);
  if (seg?.kind === 'focus') {
    const goalMs = ctx.data.config.dailyGoalMinutes * MIN;
    const runMs = st.status === 'running' && st.phaseStartedAt !== null ? Math.max(0, until - st.phaseStartedAt) : 0;
    if (runMs > 0) log = creditFocus(log, ctx.bar.key, st.phaseStartedAt!, until, goalMs);
    if (completedBlock) log = countPomodoro(log, ctx.bar.key, until, goalMs);
    bars = creditLinked(bars, ctx.data.config.linkedBarKeys, runMs, completedBlock ? 1 : 0, until);
  }
  return { log, bars };
}

/** Move to the next segment at time `at`, applying auto-start rules. */
function nextPhase(cfg: PomodoroConfig, st: PomodoroState, at: number): PomodoroState {
  const nextIndex = st.index + 1;
  const next = st.plan[nextIndex];
  if (!next) return { ...st, index: st.plan.length, status: 'complete', phaseStartedAt: null, pausedElapsedMs: 0 };
  const auto = next.kind === 'focus' ? cfg.autoStartFocus : cfg.autoStartBreaks;
  return { ...st, index: nextIndex, status: auto ? 'running' : 'waiting', phaseStartedAt: auto ? at : null, pausedElapsedMs: 0 };
}

function advanceCtx(ctx: Ctx, now: number): Ctx {
  let st = ctx.data.state;
  const cfg = ctx.data.config;
  const goalMs = cfg.dailyGoalMinutes * MIN;
  const before = ctx.doc.focusLog[ctx.bar.key]?.[dayKey(now)]?.focusMs ?? 0;
  let doc = ctx.doc;
  const transitions: Transition[] = [];
  for (let guard = 0; guard < 1000 && st.status === 'running'; guard++) {
    const end = phaseEndsAt(st);
    const seg = currentSegment(st);
    if (end === null || !seg || now < end) break;
    const credited = creditRun({ ...ctx, doc }, st, end, true);
    doc = { ...doc, focusLog: credited.log, bars: credited.bars };
    if (seg.kind === 'focus') st = { ...st, completedFocusMs: st.completedFocusMs + seg.ms };
    const next = nextPhase(cfg, st, end);
    transitions.push({
      type: 'phase-end',
      barKey: ctx.bar.key,
      ended: seg.kind,
      next: st.plan[st.index + 1] ?? null,
      nextIndex: st.index + 1,
      at: end,
      autoStarted: next.status === 'running',
    });
    if (next.status === 'complete') {
      transitions.push({ type: 'plan-complete', barKey: ctx.bar.key, focusMs: next.completedFocusMs, at: end });
    }
    st = next;
  }
  const after = doc.focusLog[ctx.bar.key]?.[dayKey(now)]?.focusMs ?? 0;
  if (goalMs > 0 && before < goalMs && after >= goalMs) {
    transitions.push({ type: 'goal-met', barKey: ctx.bar.key, day: dayKey(now), at: now });
  }
  if (!transitions.length) return ctx;
  const nextCtx = { ...ctx, doc };
  return { ...nextCtx, doc: put(nextCtx, st, null), data: { ...ctx.data, state: st }, transitions };
}

export interface PomodoroResult {
  doc: Doc;
  transitions: Transition[];
}

/** Catch up a bar over any number of phases that ended by `now`. Pure. */
export function advancePomodoro(doc: Doc, key: string, now: number): PomodoroResult {
  const ctx = getCtx(doc, key);
  if (!ctx) return { doc, transitions: [] };
  const out = advanceCtx(ctx, now);
  return { doc: out.doc, transitions: out.transitions };
}

/** Advance every Pomodoro bar. */
export function advanceAll(doc: Doc, now: number): PomodoroResult {
  let d = doc;
  const transitions: Transition[] = [];
  for (const b of doc.bars) {
    if (b.type !== 'pomodoro') continue;
    const r = advancePomodoro(d, b.key, now);
    d = r.doc;
    transitions.push(...r.transitions);
  }
  return { doc: d, transitions };
}

/** Run `op` on a bar after catching it up to `now`. */
function act(doc: Doc, key: string, now: number, op: (ctx: Ctx) => Doc): PomodoroResult {
  const ctx0 = getCtx(doc, key);
  if (!ctx0) return { doc, transitions: [] };
  const ctx = advanceCtx(ctx0, now);
  const fresh = getCtx(ctx.doc, key)!;
  return { doc: op(fresh), transitions: ctx.transitions };
}

function remainingGoalMin(doc: Doc, key: string, cfg: PomodoroConfig, now: number): number {
  return Math.round((cfg.dailyGoalMinutes * MIN - todayFocusMs(doc, key, now)) / MIN);
}

export function startPomodoro(doc: Doc, key: string, now: number): PomodoroResult {
  return act(doc, key, now, (ctx) => {
    const st = ctx.data.state;
    const cfg = ctx.data.config;
    if (st.status === 'running') return put(ctx, st, now);
    if (st.status === 'paused' || st.status === 'waiting') {
      return put(ctx, { ...st, status: 'running', phaseStartedAt: now }, now);
    }
    // idle or complete: plan the rest of today's goal, or one extra block when already met.
    const rem = remainingGoalMin(ctx.doc, ctx.bar.key, cfg, now);
    const segments = rem > 0 ? plan(rem, cfg) : plan(cfg.focusMin, cfg);
    const focusLog = stampGoal(ctx.doc.focusLog, ctx.bar.key, now, cfg.dailyGoalMinutes * MIN);
    return put(
      { ...ctx, doc: { ...ctx.doc, focusLog } },
      { plan: segments, index: 0, status: 'running', phaseStartedAt: now, pausedElapsedMs: 0, completedFocusMs: 0 },
      now,
    );
  });
}

export function pausePomodoro(doc: Doc, key: string, now: number): PomodoroResult {
  return act(doc, key, now, (ctx) => {
    const st = ctx.data.state;
    if (st.status !== 'running') return ctx.doc;
    const { log, bars } = creditRun(ctx, st, now, false);
    const next: PomodoroState = { ...st, status: 'paused', phaseStartedAt: null, pausedElapsedMs: phaseElapsed(st, now) };
    return put({ ...ctx, doc: { ...ctx.doc, focusLog: log, bars } }, next, now);
  });
}

export function togglePomodoro(doc: Doc, key: string, now: number): PomodoroResult {
  const st = advancePomodoro(doc, key, now).doc.bars.find((b) => b.key === key)?.pomodoro?.state;
  return st?.status === 'running' ? pausePomodoro(doc, key, now) : startPomodoro(doc, key, now);
}

/** End the current phase now; partial focus is credited. */
export function skipPhase(doc: Doc, key: string, now: number): PomodoroResult {
  return act(doc, key, now, (ctx) => {
    const st = ctx.data.state;
    if (st.status === 'idle' || st.status === 'complete') return ctx.doc;
    const seg = currentSegment(st);
    const { log, bars } = creditRun(ctx, st, now, false);
    const done = seg?.kind === 'focus' ? { ...st, completedFocusMs: st.completedFocusMs + phaseElapsed(st, now) } : st;
    return put({ ...ctx, doc: { ...ctx.doc, focusLog: log, bars } }, nextPhase(ctx.data.config, done, now), now);
  });
}

/** Discard the plan and rebuild it from today's remaining goal; credited focus is kept. */
export function resetPomodoro(doc: Doc, key: string, now: number): PomodoroResult {
  return act(doc, key, now, (ctx) => {
    const st = ctx.data.state;
    const { log, bars } = creditRun(ctx, st, now, false);
    const credited = { ...ctx.doc, focusLog: log, bars };
    const cfg = ctx.data.config;
    const idle: PomodoroState = { ...st, status: 'idle', phaseStartedAt: null };
    const rem = remainingGoalMin({ ...credited, bars: credited.bars.map((b) => (b.key === key ? { ...b, pomodoro: { ...ctx.data, state: idle } } : b)) }, key, cfg, now);
    return put(
      { ...ctx, doc: credited },
      { plan: plan(Math.max(0, rem), cfg), index: 0, status: 'idle', phaseStartedAt: null, pausedElapsedMs: 0, completedFocusMs: 0 },
      now,
    );
  });
}

/** Lengthen or shorten the current phase, never below the time already spent in it. */
export function adjustPhase(doc: Doc, key: string, deltaMin: number, now: number): PomodoroResult {
  return act(doc, key, now, (ctx) => {
    const st = ctx.data.state;
    const seg = currentSegment(st);
    if (!seg || st.status === 'complete') return ctx.doc;
    const ms = Math.max(seg.ms + deltaMin * MIN, MIN, Math.ceil(phaseElapsed(st, now) / 1000) * 1000);
    const planNext = st.plan.map((s, i) => (i === st.index ? { ...s, ms } : s));
    return put(ctx, { ...st, plan: planNext }, now);
  });
}

/**
 * Change the bar's configuration. An idle/complete plan is rebuilt; during a session the
 * current phase is kept and the rest of the plan is rebuilt for the remaining goal.
 */
export function configurePomodoro(doc: Doc, key: string, config: PomodoroConfig, now: number): PomodoroResult {
  return act(doc, key, now, (ctx) => {
    const st = ctx.data.state;
    const withCfg: Ctx = { ...ctx, data: { ...ctx.data, config } };
    const focusLog = stampGoal(ctx.doc.focusLog, key, now, config.dailyGoalMinutes * MIN);
    const c2: Ctx = { ...withCfg, doc: { ...ctx.doc, focusLog } };
    if (st.status === 'idle' || st.status === 'complete') {
      const rem = remainingGoalMin(c2.doc, key, config, now);
      return put(c2, { plan: plan(Math.max(0, rem), config), index: 0, status: 'idle', phaseStartedAt: null, pausedElapsedMs: 0, completedFocusMs: 0 }, now);
    }
    const seg = currentSegment(st)!;
    const keep = st.plan.slice(0, st.index + 1);
    const priorBlocks = keep.filter((s) => s.kind === 'focus').length;
    const curFocusLeft = seg.kind === 'focus' ? Math.max(0, seg.ms - phaseElapsed(st, now)) : 0;
    const remMin = Math.round((config.dailyGoalMinutes * MIN - todayFocusMs(c2.doc, key, now) - curFocusLeft) / MIN);
    const tail = plan(Math.max(0, remMin), config, priorBlocks, seg.kind === 'focus');
    return put(c2, { ...st, plan: [...keep, ...tail] }, now);
  });
}

/** The most recently used Pomodoro bar (target of keyboard commands). */
export function lastUsedPomodoro(doc: Doc): Bar | null {
  let best: Bar | null = null;
  for (const b of doc.bars) {
    if (b.type === 'pomodoro' && b.pomodoro && (!best || b.pomodoro.lastUsedAt > best.pomodoro!.lastUsedAt)) best = b;
  }
  return best;
}

/* ------------------------------------------------------------------ stats */

export interface BarStats {
  todayMs: number;
  goalMs: number;
  last7Ms: number;
  streak: number;
  bestStreak: number;
  pomodorosToday: number;
  pomodorosTotal: number;
}

export function barStats(doc: Doc, key: string, now: number): BarStats {
  const bar = doc.bars.find((b) => b.key === key);
  const goalMs = (bar?.pomodoro?.config.dailyGoalMinutes ?? 0) * MIN;
  const days = doc.focusLog[key] ?? {};
  const today = dayKey(now);
  const todayMs = todayFocusMs(doc, key, now);
  const met = (k: string) => {
    if (k === today) return goalMs > 0 && todayMs >= goalMs;
    const e = days[k];
    return !!e && e.goalMs > 0 && e.focusMs >= e.goalMs;
  };
  let last7Ms = todayMs;
  for (let i = 1; i < 7; i++) last7Ms += days[dayKey(addDays(now, -i))]?.focusMs ?? 0;

  // Current streak: ending today if met, else ending yesterday (today hasn't ended yet).
  let streak = 0;
  let i = met(today) ? 0 : 1;
  while (i < DAY_KEEP && met(dayKey(addDays(now, -i)))) {
    streak++;
    i++;
  }
  let bestStreak = 0;
  let run = 0;
  for (let j = DAY_KEEP - 1; j >= 0; j--) {
    if (met(dayKey(addDays(now, -j)))) bestStreak = Math.max(bestStreak, ++run);
    else run = 0;
  }
  const pomodorosTotal = Object.values(days).reduce((s, e) => s + e.pomodoros, 0);
  return { todayMs, goalMs, last7Ms, streak, bestStreak, pomodorosToday: days[today]?.pomodoros ?? 0, pomodorosTotal };
}

/** Informational focus total across every Pomodoro bar (no goal or streak). */
export function allBarsFocus(doc: Doc, now: number): { todayMs: number; last7Ms: number } {
  let todayMs = 0;
  let last7Ms = 0;
  for (const b of doc.bars) {
    if (b.type !== 'pomodoro') continue;
    const s = barStats(doc, b.key, now);
    todayMs += s.todayMs;
    last7Ms += s.last7Ms;
  }
  return { todayMs, last7Ms };
}

/** Remove a deleted bar's history. */
export function dropFocusLog(doc: Doc, key: string): Doc {
  if (!(key in doc.focusLog)) return doc;
  const focusLog = { ...doc.focusLog };
  delete focusLog[key];
  return { ...doc, focusLog };
}

export function mergeFocusLogs(a: FocusLog, b: FocusLog): FocusLog {
  const out: FocusLog = { ...a };
  for (const [key, days] of Object.entries(b)) {
    const mine = { ...(out[key] ?? {}) };
    for (const [d, e] of Object.entries(days)) {
      const m = mine[d];
      mine[d] = !m
        ? e
        : { focusMs: Math.max(m.focusMs, e.focusMs), pomodoros: Math.max(m.pomodoros, e.pomodoros), goalMs: e.focusMs >= m.focusMs ? e.goalMs : m.goalMs };
    }
    out[key] = mine;
  }
  return out;
}
