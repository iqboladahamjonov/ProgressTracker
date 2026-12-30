import type { Bar, DayEntry, Doc, FocusLog } from './types';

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
  /**
   * Device id of the device the user last acted on this bar from. Only that device rings, notifies
   * and records time-driven phase ends. Absent for bars saved by 1.1.0 (every device rings).
   */
  controlledBy?: string;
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

/** The oldest local date still kept in focus history (90 days including today). */
export function oldestKeptDay(now: number): string {
  return dayKey(addDays(now, -(DAY_KEEP - 1)));
}

function trim(days: FocusLog[string], now: number): FocusLog[string] {
  const oldest = oldestKeptDay(now);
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

/* --------------------------------------------------- history per device */

/** Target for the shared history written by 1.1.0 (`Doc.focusLog`). Device ids are never empty. */
export const LEGACY_LOG = '';

function getLog(doc: Doc, target: string): FocusLog {
  return target === LEGACY_LOG ? doc.focusLog : (doc.deviceLogs[target] ?? {});
}
function setLog(doc: Doc, target: string, log: FocusLog): Doc {
  return target === LEGACY_LOG ? { ...doc, focusLog: log } : { ...doc, deviceLogs: { ...doc.deviceLogs, [target]: log } };
}

/** Every day with history for a bar: the legacy entry plus each device's, added together. */
export function barDays(doc: Doc, barKey: string): Record<string, DayEntry> {
  const out: Record<string, DayEntry> = {};
  const add = (days: Record<string, DayEntry> | undefined) => {
    for (const [k, e] of Object.entries(days ?? {})) {
      const m = out[k];
      out[k] = m ? { focusMs: m.focusMs + e.focusMs, pomodoros: m.pomodoros + e.pomodoros, goalMs: Math.max(m.goalMs, e.goalMs) } : { ...e };
    }
  };
  add(doc.focusLog[barKey]);
  for (const log of Object.values(doc.deviceLogs)) add(log[barKey]);
  return out;
}

/** One day's total for a bar (legacy plus every device). */
export function dayEntry(doc: Doc, barKey: string, day: string): DayEntry | undefined {
  return barDays(doc, barKey)[day];
}

/** Whether any history exists for a bar. */
export function hasHistory(doc: Doc, barKey: string): boolean {
  return barKey in doc.focusLog || Object.values(doc.deviceLogs).some((l) => barKey in l);
}

/** A bar's history in every part (legacy and per device), e.g. to restore it after Undo. */
export interface BarHistory {
  legacy?: Record<string, DayEntry>;
  devices: Record<string, Record<string, DayEntry>>;
}
export function takeHistory(doc: Doc, barKey: string): BarHistory {
  const devices: BarHistory['devices'] = {};
  for (const [dev, log] of Object.entries(doc.deviceLogs)) if (log[barKey]) devices[dev] = log[barKey]!;
  return { ...(doc.focusLog[barKey] ? { legacy: doc.focusLog[barKey] } : {}), devices };
}
export function putHistory(doc: Doc, barKey: string, h: BarHistory): Doc {
  const focusLog = h.legacy ? { ...doc.focusLog, [barKey]: h.legacy } : doc.focusLog;
  const deviceLogs = { ...doc.deviceLogs };
  for (const [dev, days] of Object.entries(h.devices)) deviceLogs[dev] = { ...(deviceLogs[dev] ?? {}), [barKey]: days };
  return { ...doc, focusLog, deviceLogs };
}

/** Remove a bar's history from every part. */
export function dropFocusLog(doc: Doc, key: string): Doc {
  if (!hasHistory(doc, key)) return doc;
  const focusLog = { ...doc.focusLog };
  delete focusLog[key];
  const deviceLogs: Doc['deviceLogs'] = {};
  for (const [dev, log] of Object.entries(doc.deviceLogs)) {
    if (!(key in log)) {
      deviceLogs[dev] = log;
      continue;
    }
    const rest = { ...log };
    delete rest[key];
    if (Object.keys(rest).length) deviceLogs[dev] = rest;
  }
  return { ...doc, focusLog, deviceLogs };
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
  const logged = dayEntry(doc, barKey, dayKey(now))?.focusMs ?? 0;
  const bar = doc.bars.find((b) => b.key === barKey);
  const st = bar?.pomodoro?.state;
  if (!st || st.status !== 'running' || st.phaseStartedAt === null || currentSegment(st)?.kind !== 'focus') return logged;
  return logged + Math.max(0, now - Math.max(st.phaseStartedAt, startOfDay(now)));
}

/** `dev`: this device's id; absent in tests and tools, which then use the legacy history. */
type Ctx = { doc: Doc; bar: Bar; data: PomodoroData; transitions: Transition[]; dev?: string };

function getCtx(doc: Doc, key: string, dev?: string): Ctx | null {
  const bar = doc.bars.find((b) => b.key === key);
  if (!bar || bar.type !== 'pomodoro' || !bar.pomodoro) return null;
  return { doc, bar, data: bar.pomodoro, transitions: [], ...(dev ? { dev } : {}) };
}

/**
 * Where focus is recorded. A user action records on the acting device (which becomes the
 * controller). A phase that ends by time is recorded only by the controlling device, so two
 * devices advancing the same session never both count it; bars without a controller (1.1.0
 * data) keep using the shared legacy history, which merges by the larger value.
 */
function userTarget(ctx: Ctx): string {
  return ctx.dev ?? LEGACY_LOG;
}
function timeTarget(ctx: Ctx): string | null {
  const c = ctx.data.controlledBy;
  if (!ctx.dev || !c) return LEGACY_LOG;
  return c === ctx.dev ? ctx.dev : null;
}

/** Save state; a user action (`now` set) also records this device as the controller. */
function put(ctx: Ctx, state: PomodoroState, now: number | null, extra: Partial<Doc> = {}): Doc {
  const data: PomodoroData = {
    ...ctx.data,
    state,
    lastUsedAt: now ?? ctx.data.lastUsedAt,
    ...(now !== null && ctx.dev ? { controlledBy: ctx.dev } : {}),
  };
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
    // Archived bars keep their links but aren't credited until restored.
    if (!linked.has(b.key) || b.archivedAt !== undefined) return b;
    if (b.type === 'timer' && ms > 0) return { ...b, current: b.current + ms, updatedAt: now };
    if (b.type === 'counter' && blocks > 0) return { ...b, current: b.current + blocks, updatedAt: now };
    return b;
  });
}

/** Credit the current run (if it is focus) up to `until` into `target`; null records nothing. */
function creditRun(ctx: Ctx, st: PomodoroState, until: number, completedBlock: boolean, target: string | null): Doc {
  const seg = currentSegment(st);
  if (target === null || seg?.kind !== 'focus') return ctx.doc;
  const goalMs = ctx.data.config.dailyGoalMinutes * MIN;
  const runMs = st.status === 'running' && st.phaseStartedAt !== null ? Math.max(0, until - st.phaseStartedAt) : 0;
  let log = getLog(ctx.doc, target);
  if (runMs > 0) log = creditFocus(log, ctx.bar.key, st.phaseStartedAt!, until, goalMs);
  if (completedBlock) log = countPomodoro(log, ctx.bar.key, until, goalMs);
  const doc = setLog(ctx.doc, target, log);
  return { ...doc, bars: creditLinked(doc.bars, ctx.data.config.linkedBarKeys, runMs, completedBlock ? 1 : 0, until) };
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
  const target = timeTarget(ctx);
  const before = dayEntry(ctx.doc, ctx.bar.key, dayKey(now))?.focusMs ?? 0;
  let doc = ctx.doc;
  const transitions: Transition[] = [];
  for (let guard = 0; guard < 1000 && st.status === 'running'; guard++) {
    const end = phaseEndsAt(st);
    const seg = currentSegment(st);
    if (end === null || !seg || now < end) break;
    doc = creditRun({ ...ctx, doc }, st, end, true, target);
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
  const after = dayEntry(doc, ctx.bar.key, dayKey(now))?.focusMs ?? 0;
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
export function advancePomodoro(doc: Doc, key: string, now: number, dev?: string): PomodoroResult {
  const ctx = getCtx(doc, key, dev);
  if (!ctx) return { doc, transitions: [] };
  const out = advanceCtx(ctx, now);
  return { doc: out.doc, transitions: out.transitions };
}

/** Advance every Pomodoro bar. */
export function advanceAll(doc: Doc, now: number, dev?: string): PomodoroResult {
  let d = doc;
  const transitions: Transition[] = [];
  for (const b of doc.bars) {
    if (b.type !== 'pomodoro') continue;
    const r = advancePomodoro(d, b.key, now, dev);
    d = r.doc;
    transitions.push(...r.transitions);
  }
  return { doc: d, transitions };
}

/** Run `op` on a bar after catching it up to `now`. */
function act(doc: Doc, key: string, now: number, dev: string | undefined, op: (ctx: Ctx) => Doc): PomodoroResult {
  const ctx0 = getCtx(doc, key, dev);
  if (!ctx0) return { doc, transitions: [] };
  const ctx = advanceCtx(ctx0, now);
  const fresh = getCtx(ctx.doc, key, dev)!;
  return { doc: op(fresh), transitions: ctx.transitions };
}

/** A fresh, idle plan for the bar's whole session goal. */
function idlePlan(cfg: PomodoroConfig): PomodoroState {
  return { plan: plan(cfg.dailyGoalMinutes, cfg), index: 0, status: 'idle', phaseStartedAt: null, pausedElapsedMs: 0, completedFocusMs: 0 };
}

export function startPomodoro(doc: Doc, key: string, now: number, dev?: string): PomodoroResult {
  return act(doc, key, now, dev, (ctx) => {
    const st = ctx.data.state;
    const cfg = ctx.data.config;
    if (st.status === 'running') return put(ctx, st, now);
    if (st.status === 'paused' || st.status === 'waiting') {
      return put(ctx, { ...st, status: 'running', phaseStartedAt: now }, now);
    }
    // idle or complete: a new session always covers the whole goal, whatever was done today.
    const target = userTarget(ctx);
    const withGoal = setLog(ctx.doc, target, stampGoal(getLog(ctx.doc, target), ctx.bar.key, now, cfg.dailyGoalMinutes * MIN));
    return put({ ...ctx, doc: withGoal }, { ...idlePlan(cfg), status: 'running', phaseStartedAt: now }, now);
  });
}

export function pausePomodoro(doc: Doc, key: string, now: number, dev?: string): PomodoroResult {
  return act(doc, key, now, dev, (ctx) => {
    const st = ctx.data.state;
    if (st.status !== 'running') return ctx.doc;
    const credited = creditRun(ctx, st, now, false, userTarget(ctx));
    const next: PomodoroState = { ...st, status: 'paused', phaseStartedAt: null, pausedElapsedMs: phaseElapsed(st, now) };
    return put({ ...ctx, doc: credited }, next, now);
  });
}

export function togglePomodoro(doc: Doc, key: string, now: number, dev?: string): PomodoroResult {
  const st = advancePomodoro(doc, key, now, dev).doc.bars.find((b) => b.key === key)?.pomodoro?.state;
  return st?.status === 'running' ? pausePomodoro(doc, key, now, dev) : startPomodoro(doc, key, now, dev);
}

/** End the current phase now; partial focus is credited. */
export function skipPhase(doc: Doc, key: string, now: number, dev?: string): PomodoroResult {
  return act(doc, key, now, dev, (ctx) => {
    const st = ctx.data.state;
    if (st.status === 'idle' || st.status === 'complete') return ctx.doc;
    const seg = currentSegment(st);
    const credited = creditRun(ctx, st, now, false, userTarget(ctx));
    const done = seg?.kind === 'focus' ? { ...st, completedFocusMs: st.completedFocusMs + phaseElapsed(st, now) } : st;
    return put({ ...ctx, doc: credited }, nextPhase(ctx.data.config, done, now), now);
  });
}

/** Discard the plan and rebuild the whole session; credited focus is kept. */
export function resetPomodoro(doc: Doc, key: string, now: number, dev?: string): PomodoroResult {
  return act(doc, key, now, dev, (ctx) => {
    const credited = creditRun(ctx, ctx.data.state, now, false, userTarget(ctx));
    return put({ ...ctx, doc: credited }, idlePlan(ctx.data.config), now);
  });
}

/** Lengthen or shorten the current phase, never below the time already spent in it. */
export function adjustPhase(doc: Doc, key: string, deltaMin: number, now: number, dev?: string): PomodoroResult {
  return act(doc, key, now, dev, (ctx) => {
    const st = ctx.data.state;
    const seg = currentSegment(st);
    if (!seg || st.status === 'complete') return ctx.doc;
    const ms = Math.max(seg.ms + deltaMin * MIN, MIN, Math.ceil(phaseElapsed(st, now) / 1000) * 1000);
    const planNext = st.plan.map((s, i) => (i === st.index ? { ...s, ms } : s));
    return put(ctx, { ...st, plan: planNext }, now);
  });
}

/**
 * Change the bar's configuration. An idle/complete plan is rebuilt for the whole session; during a
 * session the current phase is kept and the rest is rebuilt so the session's focus adds up to the
 * goal (focus from earlier sessions today does not count).
 */
export function configurePomodoro(doc: Doc, key: string, config: PomodoroConfig, now: number, dev?: string): PomodoroResult {
  return act(doc, key, now, dev, (ctx) => {
    const st = ctx.data.state;
    const target = userTarget(ctx);
    const withGoal = setLog(ctx.doc, target, stampGoal(getLog(ctx.doc, target), key, now, config.dailyGoalMinutes * MIN));
    const c2: Ctx = { ...ctx, data: { ...ctx.data, config }, doc: withGoal };
    if (st.status === 'idle' || st.status === 'complete') return put(c2, idlePlan(config), now);
    const seg = currentSegment(st)!;
    const keep = st.plan.slice(0, st.index + 1);
    const priorBlocks = keep.filter((s) => s.kind === 'focus').length;
    const remMin = Math.round((config.dailyGoalMinutes * MIN - st.completedFocusMs - (seg.kind === 'focus' ? seg.ms : 0)) / MIN);
    const tail = plan(Math.max(0, remMin), config, priorBlocks, seg.kind === 'focus');
    return put(c2, { ...st, plan: [...keep, ...tail] }, now);
  });
}

/** Whether this device should play the sound and show the notification for a bar's phase change. */
export function shouldRing(bar: Bar, dev: string, now: number): boolean {
  const p = bar.pomodoro;
  if (!p?.controlledBy || p.controlledBy === dev) return true;
  // The controller has been silent for a day (e.g. its profile was reset): ring everywhere again.
  return now - p.lastUsedAt > 24 * 3600_000;
}

/** The most recently used Pomodoro bar (target of keyboard commands). */
export function lastUsedPomodoro(doc: Doc): Bar | null {
  let best: Bar | null = null;
  for (const b of doc.bars) {
    if (b.type === 'pomodoro' && b.pomodoro && b.archivedAt === undefined && (!best || b.pomodoro.lastUsedAt > best.pomodoro!.lastUsedAt)) best = b;
  }
  return best;
}

/* ------------------------------------------------------------------ stats */

export interface DayStat {
  /** YYYY-MM-DD. */
  day: string;
  focusMs: number;
  met: boolean;
}

export interface BarStats {
  todayMs: number;
  goalMs: number;
  last7Ms: number;
  last30Ms: number;
  streak: number;
  bestStreak: number;
  pomodorosToday: number;
  pomodoros30: number;
  /** Days in the last 30 (today included) on which the goal was met. */
  goalMetDays30: number;
  /** Daily average over the last 30 days. */
  avg30Ms: number;
  /** The last 30 days, oldest first, ending today. */
  daily30: DayStat[];
}

export function barStats(doc: Doc, key: string, now: number): BarStats {
  const bar = doc.bars.find((b) => b.key === key);
  const goalMs = (bar?.pomodoro?.config.dailyGoalMinutes ?? 0) * MIN;
  const days = barDays(doc, key);
  const today = dayKey(now);
  const todayMs = todayFocusMs(doc, key, now);
  const focusOn = (k: string) => (k === today ? todayMs : days[k]?.focusMs ?? 0);
  const met = (k: string) => {
    if (k === today) return goalMs > 0 && todayMs >= goalMs;
    const e = days[k];
    return !!e && e.goalMs > 0 && e.focusMs >= e.goalMs;
  };
  const daily30: DayStat[] = [];
  for (let i = 29; i >= 0; i--) {
    const k = dayKey(addDays(now, -i));
    daily30.push({ day: k, focusMs: focusOn(k), met: met(k) });
  }
  const last7Ms = daily30.slice(-7).reduce((s, d) => s + d.focusMs, 0);
  const last30Ms = daily30.reduce((s, d) => s + d.focusMs, 0);
  const pomodoros30 = daily30.reduce((s, d) => s + (days[d.day]?.pomodoros ?? 0), 0);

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
  return {
    todayMs,
    goalMs,
    last7Ms,
    last30Ms,
    streak,
    bestStreak,
    pomodorosToday: days[today]?.pomodoros ?? 0,
    pomodoros30,
    goalMetDays30: daily30.filter((d) => d.met).length,
    avg30Ms: Math.round(last30Ms / 30),
    daily30,
  };
}

export interface FocusTotals {
  todayMs: number;
  last7Ms: number;
  last30Ms: number;
}

/** Informational focus total across Pomodoro bars (no goal or streak); archived bars only when asked. */
export function allBarsFocus(doc: Doc, now: number, opts: { includeArchived?: boolean } = {}): FocusTotals {
  const out: FocusTotals = { todayMs: 0, last7Ms: 0, last30Ms: 0 };
  for (const b of doc.bars) {
    if (b.type !== 'pomodoro' || (b.archivedAt !== undefined && !opts.includeArchived)) continue;
    const s = barStats(doc, b.key, now);
    out.todayMs += s.todayMs;
    out.last7Ms += s.last7Ms;
    out.last30Ms += s.last30Ms;
  }
  return out;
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

/** Merge per-device histories. Each part has one writer, so keeping the larger values is exact. */
export function mergeDeviceLogs(a: Doc['deviceLogs'], b: Doc['deviceLogs']): Doc['deviceLogs'] {
  const out = { ...a };
  for (const [dev, log] of Object.entries(b)) out[dev] = mergeFocusLogs(out[dev] ?? {}, log);
  return out;
}

/** Keep only the given bars' history (legacy and per device); drops device parts left empty. */
export function keepHistoryFor(doc: Doc, live: ReadonlySet<string>): Pick<Doc, 'focusLog' | 'deviceLogs'> {
  const only = (log: FocusLog) => Object.fromEntries(Object.entries(log).filter(([k]) => live.has(k)));
  const deviceLogs: Doc['deviceLogs'] = {};
  for (const [dev, log] of Object.entries(doc.deviceLogs)) {
    const kept = only(log);
    if (Object.keys(kept).length) deviceLogs[dev] = kept;
  }
  return { focusLog: only(doc.focusLog), deviceLogs };
}
