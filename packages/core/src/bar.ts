import { DEFAULT_POMODORO_CONFIG, newPomodoroData, type PomodoroConfig } from './pomodoro';
import { DEFAULT_STEPS, type Bar, type BarType } from './types';

export function newKey(): string {
  let s = '';
  for (let i = 0; i < 12; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

export interface NewBarInput {
  type: BarType;
  name: string;
  note?: string;
  start?: number;
  end?: number;
  current?: number;
  steps?: number[];
  pomodoro?: Partial<PomodoroConfig>;
  /** Timers: Goal timer (default) or Simple timer. */
  goal?: boolean;
}

/** Create a bar with sensible defaults for its type. */
export function createBar(input: NewBarInput, now: number, order = 0): Bar {
  const { type } = input;
  const defaults: Record<BarType, { start: number; end: number; current: number }> = {
    counter: { start: 0, end: 100, current: 0 },
    clock: { start: now, end: now + 7 * 24 * 3600_000, current: now },
    timer: { start: 0, end: 60 * 60_000, current: 0 },
    pomodoro: { start: 0, end: 0, current: 0 },
  };
  const d = defaults[type];
  const config = type === 'pomodoro' ? { ...DEFAULT_POMODORO_CONFIG, ...input.pomodoro } : null;
  return {
    key: newKey(),
    name: input.name,
    note: input.note ?? '',
    type,
    start: input.start ?? d.start,
    end: input.end ?? d.end,
    current: input.current ?? d.current,
    running: type === 'clock',
    progress: {},
    steps: input.steps ?? [...DEFAULT_STEPS],
    updatedAt: now,
    order,
    ...(type === 'timer' ? { goal: input.goal !== false } : {}),
    ...(config ? { pomodoro: newPomodoroData(config, now), end: config.dailyGoalMinutes * 60_000 } : {}),
  };
}

/** The bar's value at time `now`, computed from stored timestamps (never from ticks). */
export function valueAt(bar: Bar, now: number): number {
  if (bar.type === 'clock') return now;
  if (bar.type === 'timer' && bar.progress.start !== undefined) {
    return bar.current + Math.max(0, now - bar.progress.start);
  }
  return bar.current;
}

export interface Percentile {
  percentile: number;
  overextend: boolean;
}

/**
 * Port of upstream BarCtrl.updatePercentile: supports count-down bars (start > end)
 * and clamps to 0–100, flagging values outside the range as `overextend`.
 */
export function percentile(start: number, end: number, current: number): Percentile {
  if (start === end) return { percentile: current >= end ? 100 : 0, overextend: current > end };
  const countUp = start < end;
  if (countUp) {
    if (current < start) return { percentile: 0, overextend: true };
    if (current > end) return { percentile: 100, overextend: true };
    return { percentile: (100 * (current - start)) / (end - start), overextend: false };
  }
  if (current < end) return { percentile: 100, overextend: true };
  if (current > start) return { percentile: 0, overextend: true };
  return { percentile: (100 * (start - current)) / (start - end), overextend: false };
}

export function barPercentile(bar: Bar, now: number): Percentile {
  return percentile(bar.start, bar.end, valueAt(bar, now));
}

/** True when the bar's value changes with time and the UI should tick. */
export function isTemporal(bar: Bar): boolean {
  if (bar.type === 'pomodoro') return bar.pomodoro?.state.status === 'running';
  return bar.type === 'clock' || (bar.type === 'timer' && bar.running);
}

/** Archived bars are hidden from the main list and get no alarms, badge, commands or linked credit. */
export function isArchived(bar: Bar): boolean {
  return bar.archivedAt !== undefined;
}

/** A timer that counts toward a goal (every timer except a Simple timer). */
export function isGoalTimer(bar: Bar): boolean {
  return bar.type === 'timer' && bar.goal !== false;
}

/** A timer that just counts up, with no goal. */
export function isSimpleTimer(bar: Bar): boolean {
  return bar.type === 'timer' && bar.goal === false;
}

/** Has the bar reached (or passed) its end? Simple timers never do. */
export function isComplete(bar: Bar, now: number): boolean {
  if (bar.type === 'pomodoro') return bar.pomodoro?.state.status === 'complete';
  if (isSimpleTimer(bar)) return false;
  const v = valueAt(bar, now);
  return bar.start <= bar.end ? v >= bar.end : v <= bar.end;
}

/**
 * Epoch ms at which a running timer or a clock reaches its end, or null when it never
 * will (paused, count-down, or already past). Used to schedule background alarms.
 */
export function projectedEnd(bar: Bar, now: number): number | null {
  if (bar.type === 'clock') return bar.end > now ? bar.end : null;
  if (bar.type === 'timer' && bar.running && bar.progress.start !== undefined) {
    if (isSimpleTimer(bar) || bar.start > bar.end) return null;
    const remaining = bar.end - valueAt(bar, now);
    return remaining > 0 ? now + remaining : null;
  }
  return null;
}
