import type { BarType } from './types';

export interface TimeUnits {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Port of upstream msToTimeUnits. */
export function msToTimeUnits(milliseconds: number): TimeUnits {
  if (typeof milliseconds !== 'number') {
    throw new TypeError('Only numeric types can be string formatted');
  }
  return {
    days: Math.floor(milliseconds / (1000 * 60 * 60 * 24)),
    hours: Math.floor(milliseconds / (1000 * 60 * 60)) % 24,
    minutes: Math.floor(milliseconds / (1000 * 60)) % 60,
    seconds: Math.floor(milliseconds / 1000) % 60,
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Port of upstream msToTimeString ("X day(s) H:MM:SS"), output-identical.
 * Seconds are omitted when days > 0; leading units are dropped below one hour.
 */
export function msToTimeString(milliseconds: number): string {
  const time = msToTimeUnits(milliseconds);
  let maxUnit: 'd' | 'h' | 'm' | 's' | null = null;
  let timeStr = '';

  if (time.days > 0) {
    timeStr = time.days + ' day' + (time.days > 1 ? 's' : '');
    // Upstream checks `minutes` twice; that is redundant, not a bug (seconds never show with days).
    if (time.hours || time.minutes) timeStr += ' ';
    maxUnit = 'd';
  }
  if (time.hours || (time.days && time.minutes)) {
    timeStr += time.hours + ':';
    if (!maxUnit) maxUnit = 'h';
  }
  if (time.minutes || time.hours) {
    if (maxUnit) {
      timeStr += pad2(time.minutes);
    } else {
      timeStr = String(time.minutes);
      maxUnit = 'm';
    }
  }
  if (!time.days) {
    if (maxUnit) {
      timeStr += ':' + pad2(time.seconds);
    } else {
      timeStr = String(time.seconds);
    }
  }
  return timeStr;
}

export interface ClockFormatOptions {
  locale?: string;
  timeZone?: string;
}

/** Replacement for moment's 'lll' (medium date, short time) using Intl. */
export function formatClock(epochMs: number, opts: ClockFormatOptions = {}): string {
  return new Intl.DateTimeFormat(opts.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...(opts.timeZone ? { timeZone: opts.timeZone } : {}),
  }).format(epochMs);
}

/** Port of upstream formatProgress filter. */
export function formatProgress(
  value: number,
  type: BarType,
  opts: ClockFormatOptions = {},
): string {
  switch (type) {
    case 'counter':
      return String(value);
    case 'clock':
      return formatClock(value, opts);
    case 'timer':
    case 'pomodoro':
      return msToTimeString(Math.max(0, value));
    default:
      throw new Error('No valid bar type');
  }
}

/** Compact badge text (≤4 chars) for a remaining duration in ms. */
export function badgeText(remainingMs: number): string {
  if (remainingMs <= 0) return '✓';
  const min = Math.ceil(remainingMs / 60_000);
  if (min < 100) return String(min);
  const h = Math.round(min / 60);
  if (h < 48) return h + 'h';
  return Math.round(h / 24) + 'd';
}

/** Compact badge text (≤4 chars) for elapsed time in ms: minutes under 100, then hours, then days. */
export function elapsedBadgeText(elapsedMs: number): string {
  const min = Math.floor(Math.max(0, elapsedMs) / 60_000);
  if (min < 100) return String(min);
  const h = Math.floor(min / 60);
  if (h < 48) return h + 'h';
  return Math.floor(h / 24) + 'd';
}
