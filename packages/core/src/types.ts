import type { PomodoroData } from './pomodoro';

export type BarType = 'counter' | 'clock' | 'timer' | 'pomodoro';

export const BAR_TYPES: readonly BarType[] = ['counter', 'clock', 'timer', 'pomodoro'];

export interface Bar {
  /** Unique, stable identifier. */
  key: string;
  name: string;
  /** Markdown note shown under the name. */
  note: string;
  type: BarType;
  /** Counter: number. Clock: epoch ms. Timer: elapsed ms (normally 0). */
  start: number;
  /** Counter: number. Clock: epoch ms (deadline). Timer: goal in elapsed ms. */
  end: number;
  /**
   * Counter: current count. Clock: last computed epoch ms (informational).
   * Timer: banked elapsed ms, excluding the in-flight run since `progress.start`.
   */
  current: number;
  /** Timers: true while counting. Clocks: always true. Counters: false. */
  running: boolean;
  /** Timers: `start` is the epoch ms at which the in-flight run began. */
  progress: { start?: number };
  /** Counter quick-step buttons. */
  steps: number[];
  /** Epoch ms of the last user edit, used to merge copies by key. */
  updatedAt: number;
  /** Display position, ascending. */
  order: number;
  /**
   * Timers only: true for a Goal timer (counts toward `end`), false for a Simple timer (counts
   * up with no goal; `end` keeps the last goal for switching back). Missing on load means true.
   */
  goal?: boolean;
  /**
   * Epoch ms when the bar was archived; absent while active. Archived bars are hidden from the main
   * list and get no alarms, badge or commands, but keep their focus history.
   */
  archivedAt?: number;
  /** Pomodoro bars only: configuration and session state. */
  pomodoro?: PomodoroData;
}

export type Theme = 'system' | 'light' | 'dark';
export type ToolbarClick = 'sidePanel' | 'popup';

export interface Settings {
  theme: Theme;
  notifications: boolean;
  toolbarClick: ToolbarClick;
}

export interface DayEntry {
  focusMs: number;
  pomodoros: number;
  /** The bar's daily goal that applied on this date. */
  goalMs: number;
}

/** Per-bar, per-local-date focus totals: focusLog[barKey][YYYY-MM-DD]. */
export type FocusLog = Record<string, Record<string, DayEntry>>;

export interface Doc {
  schemaVersion: number;
  bars: Bar[];
  settings: Settings;
  /**
   * Focus history written by version 1.1.0 and earlier (and still by those versions): one entry
   * per bar and day, merged by keeping the larger values. Read-only for this version.
   */
  focusLog: FocusLog;
  /**
   * Focus history per device: deviceLogs[deviceId][barKey][YYYY-MM-DD]. Each device writes only
   * its own part, so parts never conflict; a day's total is the legacy entry plus every device's.
   */
  deviceLogs: Record<string, FocusLog>;
  /** Deletion markers: bar key → epoch ms when it was deleted (kept 90 days). */
  tombstones: Record<string, number>;
}

export const DEFAULT_STEPS: readonly number[] = [-50, -5, -1, 1, 5, 50];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  notifications: true,
  toolbarClick: 'sidePanel',
};
