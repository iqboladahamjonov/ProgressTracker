// Ported from _upstream/progress-timer/test/spec/services/*.js and filters/formatprogress.js
import { describe, expect, it } from 'vitest';
import { badgeText, formatClock, formatProgress, msToTimeString, msToTimeUnits } from '../src';

describe('msToTimeUnits (upstream spec)', () => {
  it('counts time units properly', () => {
    expect(msToTimeUnits(444857000)).toEqual({ days: 5, hours: 3, minutes: 34, seconds: 17 });
  });
  it('deals with zeros', () => {
    expect(msToTimeUnits(1000)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1 });
  });
  it('floors remaining milliseconds', () => {
    expect(msToTimeUnits(1234)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1 });
  });
  it('only accepts numeric values', () => {
    expect(() => msToTimeUnits('444857000' as unknown as number)).toThrow(TypeError);
  });
});

describe('msToTimeString (upstream spec)', () => {
  it('formats all units properly', () => {
    expect(msToTimeString(444857000)).toBe('5 days 3:34');
  });
  it('pluralizes and pads properly', () => {
    expect(msToTimeString(90061000)).toBe('1 day 1:01');
  });
  it('floors remaining milliseconds', () => {
    expect(msToTimeString(90061234)).toBe('1 day 1:01');
  });
  it('only shows necessary parts', () => {
    expect(msToTimeString(1000)).toBe('1');
    expect(msToTimeString(60000)).toBe('1:00');
    expect(msToTimeString(70000)).toBe('1:10');
    expect(msToTimeString(3600000)).toBe('1:00:00');
    expect(msToTimeString(86401000)).toBe('1 day'); // no seconds with days, no trailing space
    expect(msToTimeString(86461000)).toBe('1 day 0:01');
    expect(msToTimeString(86460000)).toBe('1 day 0:01');
  });
  it('includes zeros', () => {
    expect(msToTimeString(3601000)).toBe('1:00:01');
  });
  it('only accepts numeric values', () => {
    expect(() => msToTimeString('444857000' as unknown as number)).toThrow(TypeError);
  });
});

describe('msToTimeString (spec scenarios)', () => {
  it('formats under an hour', () => {
    expect(msToTimeString(610000)).toBe('10:10');
    expect(msToTimeString(90000)).toBe('1:30');
    expect(msToTimeString(5000)).toBe('5');
  });
  it('formats with hours', () => {
    expect(msToTimeString(3723000)).toBe('1:02:03');
  });
  it('formats with days', () => {
    expect(msToTimeString((2 * 24 * 3600 + 3 * 3600 + 4 * 60) * 1000)).toBe('2 days 3:04');
  });
  it('keeps "2 days" free of a trailing space when only seconds remain', () => {
    expect(msToTimeString(2 * 86400000 + 5000)).toBe('2 days');
  });
});

describe('formatProgress (upstream spec)', () => {
  it('formats counters', () => {
    expect(formatProgress(33855, 'counter')).toBe('33855');
  });
  it('formats clocks like moment lll (Intl adds a comma after the year)', () => {
    // Upstream expected "Sep 2, 2015 4:17 PM" in the author's Mountain time zone.
    expect(formatProgress(1441232227382, 'clock', { locale: 'en-US', timeZone: 'America/Denver' })).toMatch(
      /^Sep 2, 2015,? 4:17\s?PM$/,
    );
    expect(formatClock(1441232227382, { locale: 'en-US', timeZone: 'America/Denver' })).toContain('2015');
  });
  it('formats timers via msToTimeString', () => {
    expect(formatProgress(86460000, 'timer')).toBe('1 day 0:01');
  });
});

describe('badgeText', () => {
  it('shows minutes, hours, days and done', () => {
    expect(badgeText(0)).toBe('✓');
    expect(badgeText(61_000)).toBe('2');
    expect(badgeText(99 * 60_000)).toBe('99');
    expect(badgeText(3 * 3600_000)).toBe('3h');
    expect(badgeText(5 * 86400_000)).toBe('5d');
  });
});
