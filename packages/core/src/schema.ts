import { createBar, newKey } from './bar';
import {
  DEFAULT_POMODORO_CONFIG,
  newPomodoroData,
  oldestKeptDay,
  plan,
  SOUNDS,
  type PomodoroConfig,
  type PomodoroData,
  type PomodoroStatus,
  type Segment,
  type SoundId,
} from './pomodoro';
import { normalizeOrder } from './reducers';
import { BAR_TYPES, DEFAULT_SETTINGS, DEFAULT_STEPS, type Bar, type Doc, type FocusLog, type Settings } from './types';

/** 1: rebuild. 2: adds Pomodoro bars and `focusLog`. 3: adds deletion markers (`tombstones`). */
export const SCHEMA_VERSION = 3;

export function emptyDoc(): Doc {
  return { schemaVersion: SCHEMA_VERSION, bars: [], settings: { ...DEFAULT_SETTINGS }, focusLog: {}, deviceLogs: {}, tombstones: {} };
}

export class SchemaError extends Error {
  override name = 'SchemaError';
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

/**
 * Version 0 is the upstream progress-timer export (`diss-export.json`):
 * `{ barWidth, bars: [{ key, name, note, type, start, end, current, running?, progress?, curly }] }`.
 * Missing `running`: timers run only if `progress.start` is set; clocks always run.
 * Unknown fields (`curly`, `barWidth`, ...) are dropped.
 */
function migrateV0(raw: Json, now: number): Doc {
  const rawBars = Array.isArray(raw.bars) ? raw.bars : [];
  const bars: Bar[] = [];
  rawBars.forEach((rb, i) => {
    if (!isObj(rb)) return;
    const type = rb.type;
    if (typeof type !== 'string' || !(BAR_TYPES as readonly string[]).includes(type)) return;
    const base = createBar({ type: type as Bar['type'], name: str(rb.name, 'Untitled') }, now, i);
    const progress = isObj(rb.progress) && typeof rb.progress.start === 'number' ? { start: rb.progress.start } : {};
    let running: boolean;
    if (type === 'clock') running = true;
    else if (type === 'timer') running = progress.start !== undefined;
    else running = false;
    bars.push({
      ...base,
      key: str(rb.key) || newKey(),
      note: str(rb.note),
      start: num(rb.start, base.start),
      end: num(rb.end, base.end),
      current: num(rb.current, base.current),
      running,
      progress: type === 'timer' && running ? progress : {},
    });
  });
  return { schemaVersion: 1, bars, settings: { ...DEFAULT_SETTINGS }, focusLog: {}, deviceLogs: {}, tombstones: {} };
}

const SOUND_IDS = new Set<string>([...SOUNDS.map((x) => x.id), 'none']);
const STATUSES = new Set<string>(['idle', 'running', 'paused', 'waiting', 'complete']);
const KINDS = new Set<string>(['focus', 'short', 'long']);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);

function sanitizePomodoro(raw: unknown, now: number): PomodoroData {
  const r = isObj(raw) ? raw : {};
  const c = isObj(r.config) ? r.config : {};
  const d = DEFAULT_POMODORO_CONFIG;
  const pos = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? v : f);
  const sound = (v: unknown, f: SoundId) => (typeof v === 'string' && SOUND_IDS.has(v) ? (v as SoundId) : f);
  const config: PomodoroConfig = {
    dailyGoalMinutes: pos(c.dailyGoalMinutes, d.dailyGoalMinutes),
    focusMin: pos(c.focusMin, d.focusMin),
    shortBreakMin: pos(c.shortBreakMin, d.shortBreakMin),
    longBreakMin: pos(c.longBreakMin, d.longBreakMin),
    longBreakEvery: pos(c.longBreakEvery, d.longBreakEvery),
    autoStartBreaks: bool(c.autoStartBreaks, d.autoStartBreaks),
    autoStartFocus: bool(c.autoStartFocus, d.autoStartFocus),
    focusEndSound: sound(c.focusEndSound, d.focusEndSound),
    breakEndSound: sound(c.breakEndSound, d.breakEndSound),
    volume: typeof c.volume === 'number' && c.volume >= 0 && c.volume <= 1 ? c.volume : d.volume,
    // Earlier builds stored a single `linkedBarKey`; carry it over into the list.
    linkedBarKeys: Array.isArray(c.linkedBarKeys)
      ? [...new Set(c.linkedBarKeys.filter((k): k is string => typeof k === 'string' && k.length > 0))]
      : typeof c.linkedBarKey === 'string' && c.linkedBarKey
        ? [c.linkedBarKey]
        : [],
  };
  const st = isObj(r.state) ? r.state : null;
  const segs: Segment[] | null =
    st && Array.isArray(st.plan) && st.plan.every((x) => isObj(x) && KINDS.has(String(x.kind)) && typeof x.ms === 'number' && x.ms > 0)
      ? (st.plan as Segment[])
      : null;
  if (!st || !segs || typeof st.status !== 'string' || !STATUSES.has(st.status)) {
    return newPomodoroData(config, now);
  }
  const status = st.status as PomodoroStatus;
  const running = status === 'running' && typeof st.phaseStartedAt === 'number';
  return {
    config,
    state: {
      plan: segs.length || status !== 'idle' ? segs : plan(config.dailyGoalMinutes, config),
      index: Math.min(Math.max(0, Math.floor(num(st.index, 0))), segs.length),
      status: status === 'running' && !running ? 'paused' : status,
      phaseStartedAt: running ? (st.phaseStartedAt as number) : null,
      pausedElapsedMs: Math.max(0, num(st.pausedElapsedMs, 0)),
      completedFocusMs: Math.max(0, num(st.completedFocusMs, 0)),
    },
    lastUsedAt: num(r.lastUsedAt, 0),
    ...(typeof r.controlledBy === 'string' && r.controlledBy.length > 0 && r.controlledBy.length <= 64 ? { controlledBy: r.controlledBy } : {}),
  };
}

/** Valid entries of live Pomodoro bars only, without days older than the 90 kept. */
function sanitizeFocusLog(raw: unknown, keys: Set<string>, now: number): FocusLog {
  if (!isObj(raw)) return {};
  const oldest = oldestKeptDay(now);
  const out: FocusLog = {};
  for (const [key, days] of Object.entries(raw)) {
    if (!keys.has(key) || !isObj(days)) continue;
    const clean: FocusLog[string] = {};
    for (const [day, e] of Object.entries(days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < oldest || !isObj(e)) continue;
      clean[day] = {
        focusMs: Math.max(0, num(e.focusMs, 0)),
        pomodoros: Math.max(0, Math.floor(num(e.pomodoros, 0))),
        goalMs: Math.max(0, num(e.goalMs, 0)),
      };
    }
    out[key] = clean;
  }
  return out;
}

function sanitizeBar(rb: unknown, i: number, now: number): Bar | null {
  if (!isObj(rb)) return null;
  const type = rb.type;
  if (typeof type !== 'string' || !(BAR_TYPES as readonly string[]).includes(type)) return null; // unknown types are skipped
  const base = createBar({ type: type as Bar['type'], name: str(rb.name, 'Untitled') }, now, i);
  const progress = isObj(rb.progress) && typeof rb.progress.start === 'number' ? { start: rb.progress.start } : {};
  const steps = Array.isArray(rb.steps) && rb.steps.every((s) => typeof s === 'number' && Number.isFinite(s))
    ? (rb.steps as number[])
    : [...DEFAULT_STEPS];
  return {
    key: str(rb.key) || newKey(),
    name: str(rb.name, 'Untitled'),
    note: str(rb.note),
    type: base.type,
    start: num(rb.start, base.start),
    end: num(rb.end, base.end),
    current: num(rb.current, base.current),
    running: type === 'clock' ? true : type === 'timer' ? rb.running === true : false,
    progress: type === 'timer' && rb.running === true ? progress : {},
    steps,
    updatedAt: num(rb.updatedAt, 0),
    order: num(rb.order, i),
    ...(typeof rb.archivedAt === 'number' && Number.isFinite(rb.archivedAt) && rb.archivedAt > 0 ? { archivedAt: rb.archivedAt } : {}),
    // Timers shipped before 1.2 were all goal timers.
    ...(type === 'timer' ? { goal: rb.goal !== false } : {}),
    ...(type === 'pomodoro' ? { pomodoro: sanitizePomodoro(rb.pomodoro, now), running: false } : {}),
  };
}

function sanitizeTombstones(raw: unknown): Record<string, number> {
  if (!isObj(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) if (k && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
  return out;
}

function sanitizeSettings(raw: unknown): Settings {
  const s = isObj(raw) ? raw : {};
  return {
    theme: s.theme === 'light' || s.theme === 'dark' || s.theme === 'system' ? s.theme : DEFAULT_SETTINGS.theme,
    notifications: typeof s.notifications === 'boolean' ? s.notifications : DEFAULT_SETTINGS.notifications,
    toolbarClick: s.toolbarClick === 'popup' || s.toolbarClick === 'sidePanel' ? s.toolbarClick : DEFAULT_SETTINGS.toolbarClick,
  };
}

/**
 * Validate and upgrade any supported document to the current schema.
 * Throws SchemaError for input that is not a recognisable document.
 */
export function migrate(input: unknown, now: number = Date.now()): Doc {
  if (!isObj(input)) throw new SchemaError('Not a Progress Tracker document (expected a JSON object).');
  let raw: Json = input;
  const version = raw.schemaVersion;
  if (version === undefined) {
    if (!Array.isArray(raw.bars)) throw new SchemaError('Document has no "bars" list.');
    raw = migrateV0(raw, now) as unknown as Json;
  } else if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new SchemaError(`Unsupported schemaVersion: ${String(version)}`);
  } else if (version > SCHEMA_VERSION) {
    throw new SchemaError(`Document schemaVersion ${version} is newer than this app supports (${SCHEMA_VERSION}).`);
  }
  if (!Array.isArray(raw.bars)) throw new SchemaError('Document has no "bars" list.');
  // v1 → v2: Pomodoro bars and focusLog were added; v1 documents simply have neither.
  const bars = raw.bars
    .map((b, i) => sanitizeBar(b, i, now))
    .filter((b): b is Bar => b !== null)
    .map((b) => (b.type === 'pomodoro' ? { ...b, running: b.pomodoro?.state.status === 'running' } : b));
  // v2 → v3: deletion markers were added; older documents have none.
  const tombstones = sanitizeTombstones(raw.tombstones);
  const live = bars.filter((b) => !(b.key in tombstones) || b.updatedAt > tombstones[b.key]!);
  const pomodoroKeys = new Set(live.filter((b) => b.type === 'pomodoro').map((b) => b.key));
  const focusLog = sanitizeFocusLog(raw.focusLog, pomodoroKeys, now);
  // 1.2: per-device history (optional; older documents have none).
  const deviceLogs: Doc['deviceLogs'] = {};
  if (isObj(raw.deviceLogs)) {
    for (const [dev, log] of Object.entries(raw.deviceLogs)) {
      if (!dev || dev.length > 64) continue;
      const clean = sanitizeFocusLog(log, pomodoroKeys, now);
      for (const k of Object.keys(clean)) if (!Object.keys(clean[k]!).length) delete clean[k];
      if (Object.keys(clean).length) deviceLogs[dev] = clean;
    }
  }
  return { schemaVersion: SCHEMA_VERSION, bars: normalizeOrder(live), settings: sanitizeSettings(raw.settings), focusLog, deviceLogs, tombstones };
}

/** Parse exported JSON text. Throws SchemaError with a readable message. */
export function parseDoc(text: string, now: number = Date.now()): Doc {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SchemaError('The file is not valid JSON.');
  }
  return migrate(data, now);
}

export function serializeDoc(doc: Doc): string {
  return JSON.stringify(doc, null, 2);
}
