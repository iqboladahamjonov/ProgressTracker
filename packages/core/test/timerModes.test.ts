import { describe, expect, it } from 'vitest';
import {
  createBar,
  elapsedBadgeText,
  emptyDoc,
  isComplete,
  isGoalTimer,
  migrate,
  projectedEnd,
  startTimer,
  updateBar,
  valueAt,
} from '../src';

const T0 = 1_700_000_000_000;
const H = 3600_000;

describe('timer modes', () => {
  it('loads a 1.1.0 timer without the flag as a Goal timer', () => {
    const doc = { ...emptyDoc(), bars: [{ key: 'a', name: 'Old', type: 'timer', start: 0, end: H, current: 0, running: false, progress: {}, steps: [], updatedAt: 1, order: 0 }] };
    const bar = migrate(doc, T0).bars[0]!;
    expect(bar.goal).toBe(true);
    expect(isGoalTimer(bar)).toBe(true);
  });

  it('keeps an explicit Simple flag and drops the flag from other types', () => {
    const bars = [
      { ...createBar({ type: 'timer', name: 'S', goal: false }, T0), key: 's' },
      { ...createBar({ type: 'counter', name: 'C' }, T0), key: 'c', goal: false },
    ];
    const loaded = migrate({ ...emptyDoc(), bars }, T0).bars;
    expect(loaded.find((b) => b.key === 's')!.goal).toBe(false);
    expect('goal' in loaded.find((b) => b.key === 'c')!).toBe(false);
  });

  it('a new timer is a Goal timer with a 1-hour goal', () => {
    const bar = createBar({ type: 'timer', name: 'T' }, T0);
    expect(bar.goal).toBe(true);
    expect(bar.end).toBe(H);
  });

  it('switching modes keeps elapsed time, running state and the goal (4 h → Simple → 5 h)', () => {
    let bar = startTimer(createBar({ type: 'timer', name: 'T', end: 4 * H }, T0), T0);
    const t1 = T0 + H;
    const simple = updateBar(bar, { goal: false }, t1);
    expect(simple.running).toBe(true);
    expect(simple.current).toBe(bar.current);
    expect(simple.progress).toEqual(bar.progress);
    expect(simple.end).toBe(4 * H);
    expect(valueAt(simple, t1)).toBe(H);
    bar = updateBar(simple, { goal: true, end: 5 * H }, t1);
    expect(valueAt(bar, t1)).toBe(H);
    expect(projectedEnd(bar, t1)).toBe(t1 + 4 * H);
  });

  it('a Simple timer never completes and schedules no alarm', () => {
    const bar = startTimer(createBar({ type: 'timer', name: 'S', goal: false, end: H }, T0), T0);
    expect(isComplete(bar, T0 + 5 * H)).toBe(false);
    expect(projectedEnd(bar, T0)).toBeNull();
  });
});

describe('elapsedBadgeText', () => {
  it('shows minutes, hours, then days', () => {
    expect(elapsedBadgeText(0)).toBe('0');
    expect(elapsedBadgeText(59_999)).toBe('0');
    expect(elapsedBadgeText(99 * 60_000)).toBe('99');
    expect(elapsedBadgeText(100 * 60_000)).toBe('1h');
    expect(elapsedBadgeText(47 * H + 59 * 60_000)).toBe('47h');
    expect(elapsedBadgeText(48 * H)).toBe('2d');
  });
});
