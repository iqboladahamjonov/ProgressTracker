import { pausePomodoro } from './pomodoro';
import { pauseTimer } from './reducers';
import type { Doc } from './types';

/**
 * Archive a bar: pause it first (a timer banks its time, a Pomodoro credits focus so far),
 * then mark it archived. Its history and links are kept.
 */
export function archiveBar(doc: Doc, key: string, now: number, dev?: string): Doc {
  const bar = doc.bars.find((b) => b.key === key);
  if (!bar || bar.archivedAt !== undefined) return doc;
  let d = doc;
  if (bar.type === 'pomodoro') d = pausePomodoro(d, key, now, dev).doc;
  return {
    ...d,
    bars: d.bars.map((b) => {
      if (b.key !== key) return b;
      const paused = b.type === 'timer' ? pauseTimer(b, now) : b;
      return { ...paused, archivedAt: now, updatedAt: now };
    }),
  };
}

/** Return an archived bar to the main list, paused, at its previous position. */
export function restoreBar(doc: Doc, key: string, now: number): Doc {
  return {
    ...doc,
    bars: doc.bars.map((b) => {
      if (b.key !== key || b.archivedAt === undefined) return b;
      const rest = { ...b, updatedAt: now };
      delete rest.archivedAt;
      return rest;
    }),
  };
}
