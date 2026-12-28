import { describe, expect, it } from 'vitest';
import {
  barPercentile,
  createBar,
  isComplete,
  isTemporal,
  moveBar,
  pauseTimer,
  percentile,
  projectedEnd,
  resetTimer,
  setCounter,
  startTimer,
  stepCounter,
  toggleTimer,
  valueAt,
} from '../src';

const T0 = 1_700_000_000_000;

describe('percentile', () => {
  it('inside range', () => {
    expect(percentile(0, 5000, 2000)).toEqual({ percentile: 40, overextend: false });
  });
  it('beyond end', () => {
    expect(percentile(0, 61200000, 76543892)).toEqual({ percentile: 100, overextend: true });
  });
  it('below start', () => {
    expect(percentile(10, 20, 5)).toEqual({ percentile: 0, overextend: true });
  });
  it('count-down', () => {
    expect(percentile(100, 0, 25)).toEqual({ percentile: 75, overextend: false });
    expect(percentile(100, 0, -5)).toEqual({ percentile: 100, overextend: true });
    expect(percentile(100, 0, 105)).toEqual({ percentile: 0, overextend: true });
  });
  it('degenerate range does not divide by zero', () => {
    expect(percentile(5, 5, 5).percentile).toBe(100);
  });
});

describe('bar model', () => {
  it('new bars have required fields', () => {
    for (const type of ['counter', 'clock', 'timer'] as const) {
      const b = createBar({ type, name: 'x' }, T0);
      expect(b.key).toMatch(/^[0-9a-f]{12}$/);
      expect(typeof b.start).toBe('number');
      expect(b.running).toBe(type === 'clock');
    }
  });
  it('clock: halfway to a due date', () => {
    const start = Date.UTC(2026, 3, 1);
    const end = Date.UTC(2026, 3, 30);
    const clock = createBar({ type: 'clock', name: 'due', start, end }, start);
    expect(barPercentile(clock, start + (end - start) / 2).percentile).toBe(50);
    expect(isTemporal(clock)).toBe(true);
  });
});

describe('counter', () => {
  it('quick step', () => {
    const c = createBar({ type: 'counter', name: 'Words', current: 2000, end: 5000 }, T0);
    const next = stepCounter(c, 5, T0 + 1);
    expect(next.current).toBe(2005);
    expect(next.updatedAt).toBe(T0 + 1);
  });
  it('direct entry ignores non-finite input', () => {
    const c = createBar({ type: 'counter', name: 'c' }, T0);
    expect(setCounter(c, 42, T0).current).toBe(42);
    expect(setCounter(c, Number.NaN, T0).current).toBe(0);
  });
});

describe('timer', () => {
  const timer = () => createBar({ type: 'timer', name: 't', end: 600_000 }, T0);

  it('start and pause', () => {
    const paused = pauseTimer(startTimer(timer(), T0), T0 + 90_000);
    expect(paused.current).toBe(90_000);
    expect(paused.running).toBe(false);
    expect(paused.progress).toEqual({});
  });
  it('survives closing the view (value computed from timestamps)', () => {
    const running = startTimer(timer(), T0);
    expect(valueAt(running, T0 + 10 * 60_000)).toBe(600_000);
    expect(isComplete(running, T0 + 10 * 60_000)).toBe(true);
  });
  it('start while already started banks time first', () => {
    const t = startTimer(timer(), T0);
    const again = startTimer(t, T0 + 30_000);
    expect(again.current).toBe(30_000);
    expect(again.progress.start).toBe(T0 + 30_000);
    expect(valueAt(again, T0 + 40_000)).toBe(40_000);
  });
  it('reset keeps running state', () => {
    const running = resetTimer(startTimer(timer(), T0), T0 + 5000);
    expect(running.running).toBe(true);
    expect(valueAt(running, T0 + 6000)).toBe(1000);
    const paused = resetTimer(pauseTimer(startTimer(timer(), T0), T0 + 5000), T0 + 6000);
    expect(paused.current).toBe(0);
    expect(paused.running).toBe(false);
  });
  it('toggle', () => {
    const t = toggleTimer(timer(), T0);
    expect(t.running).toBe(true);
    expect(toggleTimer(t, T0 + 1).running).toBe(false);
  });
  it('projected end for alarms', () => {
    const t = startTimer(timer(), T0);
    expect(projectedEnd(t, T0 + 1000)).toBe(T0 + 600_000);
    expect(projectedEnd(pauseTimer(t, T0 + 1000), T0 + 2000)).toBeNull();
    expect(projectedEnd(t, T0 + 700_000)).toBeNull();
  });
});

describe('reorder', () => {
  it('moves and renumbers', () => {
    const bars = ['a', 'b', 'c'].map((n, i) => createBar({ type: 'counter', name: n }, T0, i));
    const moved = moveBar(bars, 2, 1, T0 + 1);
    expect(moved.map((b) => b.name)).toEqual(['a', 'c', 'b']);
    expect(moved.map((b) => b.order)).toEqual([0, 1, 2]);
    expect(moveBar(bars, 0, 5, T0)).toHaveLength(3);
  });
});
