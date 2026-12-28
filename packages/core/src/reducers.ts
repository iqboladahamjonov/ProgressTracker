import type { Bar } from './types';

/** Bank in-flight timer time into `current` and clear `progress`. */
function bank(bar: Bar, now: number): Bar {
  if (bar.progress.start === undefined) return bar;
  return {
    ...bar,
    current: bar.current + Math.max(0, now - bar.progress.start),
    progress: {},
  };
}

export function startTimer(bar: Bar, now: number): Bar {
  if (bar.type !== 'timer') return bar;
  // Upstream recovery: starting while already started banks the elapsed time first.
  const banked = bank(bar, now);
  return { ...banked, running: true, progress: { start: now }, updatedAt: now };
}

export function pauseTimer(bar: Bar, now: number): Bar {
  if (bar.type !== 'timer') return bar;
  return { ...bank(bar, now), running: false, progress: {}, updatedAt: now };
}

export function toggleTimer(bar: Bar, now: number): Bar {
  return bar.running ? pauseTimer(bar, now) : startTimer(bar, now);
}

/** Reset elapsed time to 0; the running state is unchanged. */
export function resetTimer(bar: Bar, now: number): Bar {
  if (bar.type !== 'timer') return bar;
  return {
    ...bar,
    current: 0,
    progress: bar.running ? { start: now } : {},
    updatedAt: now,
  };
}

export function stepCounter(bar: Bar, delta: number, now: number): Bar {
  if (bar.type !== 'counter') return bar;
  return { ...bar, current: bar.current + delta, updatedAt: now };
}

export function setCounter(bar: Bar, value: number, now: number): Bar {
  if (bar.type !== 'counter' || !Number.isFinite(value)) return bar;
  return { ...bar, current: value, updatedAt: now };
}

export function updateBar(bar: Bar, patch: Partial<Omit<Bar, 'key'>>, now: number): Bar {
  return { ...bar, ...patch, key: bar.key, updatedAt: now };
}

/** Sort by `order` and renumber 0..n-1. */
export function normalizeOrder(bars: Bar[]): Bar[] {
  return [...bars].sort((a, b) => a.order - b.order).map((b, i) => (b.order === i ? b : { ...b, order: i }));
}

/** Move the bar at `from` to `to` (indexes into the ordered list). */
export function moveBar(bars: Bar[], from: number, to: number, now: number): Bar[] {
  const ordered = normalizeOrder(bars);
  if (from < 0 || from >= ordered.length || to < 0 || to >= ordered.length || from === to) {
    return ordered;
  }
  const [moved] = ordered.splice(from, 1);
  if (!moved) return ordered;
  ordered.splice(to, 0, moved);
  return ordered.map((b, i) => (b.order === i ? b : { ...b, order: i, updatedAt: now }));
}
