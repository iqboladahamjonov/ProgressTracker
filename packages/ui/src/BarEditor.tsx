import {
  createBar,
  DEFAULT_POMODORO_CONFIG,
  DEFAULT_STEPS,
  plan,
  renderMarkdown,
  planTotals,
  soundFile,
  SOUNDS,
  updateBar,
  validateConfig,
  type Bar,
  type BarType,
  type PomodoroConfig,
  type SoundId,
} from '@progress-tracker/core';
import { useState } from 'preact/hooks';
import { hm } from './PomodoroCard';
import { fromLocalInput, splitDuration, toLocalInput } from './util';

export interface BarEditorProps {
  /** Existing bar to edit, or undefined to create one. */
  bar?: Bar;
  order: number;
  /** All bars, for the Pomodoro link-to-bar picker. */
  bars?: Bar[];
  /** Resolve a packaged asset path (sounds) to a playable URL. */
  assetUrl?: (path: string) => string;
  onSave: (bar: Bar) => void;
  onCancel: () => void;
  /** Archive the bar being edited (existing bars only). */
  onArchive?: () => void;
}

const TYPE_HELP: Record<BarType, string> = {
  counter: 'Count anything — words, pages, items. Use the quick-step buttons.',
  clock: 'Time until a due date. Fills as real time passes.',
  timer: 'A stopwatch. Count toward a goal duration, or just count up. Start and pause as you work.',
  pomodoro: 'A daily focus goal split into focus sessions with short and long breaks.',
};

const TYPE_NAMES: Record<BarType, string> = { counter: 'Counter', clock: 'Due date', timer: 'Timer', pomodoro: 'Pomodoro' };

export function playSound(id: SoundId, volume: number, assetUrl: (p: string) => string = (p) => p) {
  const file = soundFile(id);
  if (!file) return;
  const audio = new Audio(assetUrl(file));
  audio.volume = Math.max(0, Math.min(1, volume));
  void audio.play().catch(() => undefined);
}

export function BarEditor({ bar, order, bars = [], assetUrl, onSave, onCancel, onArchive }: BarEditorProps) {
  const now = Date.now();
  const [type, setType] = useState<BarType>(bar?.type ?? 'counter');
  const [name, setName] = useState(bar?.name ?? '');
  const [note, setNote] = useState(bar?.note ?? '');
  const [start, setStart] = useState(String(bar?.type === 'counter' ? bar.start : 0));
  const [end, setEnd] = useState(String(bar?.type === 'counter' ? bar.end : 100));
  const [current, setCurrent] = useState(String(bar?.type === 'counter' ? bar.current : 0));
  const [steps, setSteps] = useState((bar?.steps ?? DEFAULT_STEPS).join(', '));
  const goal = splitDuration(bar?.type === 'timer' && bar.end > 0 ? bar.end : 60 * 60_000);
  const [goalMode, setGoalMode] = useState(bar?.type === 'timer' ? bar.goal !== false : true);
  const [noteTab, setNoteTab] = useState<'edit' | 'preview'>('edit');
  const [gh, setGh] = useState(String(goal.h));
  const [gm, setGm] = useState(String(goal.m));
  const [gs, setGs] = useState(String(goal.s));
  const [clockStart, setClockStart] = useState(toLocalInput(bar?.type === 'clock' ? bar.start : now));
  const [clockEnd, setClockEnd] = useState(
    toLocalInput(bar?.type === 'clock' ? bar.end : now + 7 * 24 * 3600_000),
  );
  const [error, setError] = useState('');
  const [pc, setPc] = useState<PomodoroConfig>(bar?.pomodoro?.config ?? { ...DEFAULT_POMODORO_CONFIG });
  const setP = <K extends keyof PomodoroConfig>(k: K, v: PomodoroConfig[K]) => setPc((c) => ({ ...c, [k]: v }));
  const numP = (k: 'dailyGoalMinutes' | 'focusMin' | 'shortBreakMin' | 'longBreakMin' | 'longBreakEvery') => (e: Event) =>
    setP(k, Number((e.currentTarget as HTMLInputElement).value));
  const preview = planTotals(plan(pc.dailyGoalMinutes, pc));
  const linkable = bars.filter((b) => (b.type === 'timer' || b.type === 'counter') && b.key !== bar?.key);
  // Archived bars keep existing links (they work again after restore) but aren't offered.
  const offered = linkable.filter((b) => b.archivedAt === undefined);
  const archivedLinks = linkable.filter((b) => b.archivedAt !== undefined && pc.linkedBarKeys.includes(b.key));

  const submit = (e: Event) => {
    e.preventDefault();
    if (!name.trim()) return setError('Give the bar a name.');
    let fields: Pick<Bar, 'start' | 'end' | 'current'> & { steps?: number[]; goal?: boolean };
    if (type === 'pomodoro') {
      const errs = Object.values(validateConfig(pc));
      if (errs.length) return setError(errs[0]!);
      const base = { name: name.trim(), note };
      // Keep only links to bars that still exist and can receive focus.
      const pcOut = { ...pc, linkedBarKeys: pc.linkedBarKeys.filter((k) => linkable.some((b) => b.key === k)) };
      if (bar && bar.type === 'pomodoro' && bar.pomodoro) {
        // State is kept; the App applies the new config through configurePomodoro().
        onSave({ ...updateBar(bar, base, Date.now()), pomodoro: { ...bar.pomodoro, config: pcOut } });
      } else {
        const fresh = createBar({ type, ...base, pomodoro: pcOut }, Date.now(), bar?.order ?? order);
        onSave(bar ? { ...fresh, key: bar.key } : fresh);
      }
      return;
    } else if (type === 'counter') {
      const [s, en, c] = [Number(start), Number(end), Number(current)];
      if (![s, en, c].every(Number.isFinite)) return setError('Start, end and current must be numbers.');
      if (s === en) return setError('Start and end must differ.');
      const parsed = steps
        .split(/[,\s]+/)
        .filter(Boolean)
        .map((x) => Number(x.replace('−', '-')));
      if (!parsed.length || !parsed.every((x) => Number.isFinite(x) && x !== 0)) {
        return setError('Quick steps must be non-zero numbers, e.g. -5, -1, 1, 5.');
      }
      fields = { start: s, end: en, current: c, steps: parsed };
    } else if (type === 'timer') {
      let ms = ((Number(gh) || 0) * 3600 + (Number(gm) || 0) * 60 + (Number(gs) || 0)) * 1000;
      if (goalMode && ms <= 0) return setError('The goal must be longer than zero.');
      // A Simple timer keeps its last goal (hidden) so switching back pre-fills it.
      if (ms <= 0) ms = bar?.type === 'timer' && bar.end > 0 ? bar.end : 60 * 60_000;
      fields = { start: 0, end: ms, current: bar?.type === 'timer' ? bar.current : 0, goal: goalMode };
    } else {
      const s = fromLocalInput(clockStart);
      const en = fromLocalInput(clockEnd);
      if (!Number.isFinite(s) || !Number.isFinite(en)) return setError('Pick both dates.');
      if (en <= s) return setError('The due date must be after the start.');
      fields = { start: s, end: en, current: Date.now() };
    }
    const base = { name: name.trim(), note, ...fields };
    if (bar && bar.type === type) {
      onSave(updateBar(bar, base, Date.now()));
    } else if (bar) {
      // Type changed: rebuild the bar but keep its identity and position.
      const fresh = createBar({ type, ...base }, Date.now(), bar.order);
      onSave({ ...fresh, key: bar.key });
    } else {
      onSave(createBar({ type, ...base }, Date.now(), order));
    }
  };

  return (
    <form class="card editor" onSubmit={submit} aria-label={bar ? `Edit ${bar.name}` : 'Add a new bar'}>
      <h2>{bar ? 'Edit bar' : 'Add a new bar'}</h2>
      <fieldset class="types">
        <legend>Type</legend>
        {(['counter', 'clock', 'timer', 'pomodoro'] as const).map((t) => (
          <label key={t} class={type === t ? 'chip on' : 'chip'}>
            <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} />
            {TYPE_NAMES[t]}
          </label>
        ))}
      </fieldset>
      <p class="hint">{TYPE_HELP[type]}</p>
      <label>
        Name
        <input value={name} onInput={(e) => setName(e.currentTarget.value)} required maxLength={120} autoFocus />
      </label>
      <div class="note-field">
        <div class="note-head">
          <label for="bar-note" id="bar-note-label">
            Note — markdown
          </label>
          <div class="note-tabs" role="tablist" aria-label="Note view">
            {(['edit', 'preview'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`note-tab-${t}`}
                class={noteTab === t ? 'tab on' : 'tab'}
                aria-selected={noteTab === t}
                aria-controls={`note-panel-${t}`}
                tabIndex={noteTab === t ? 0 : -1}
                onClick={() => setNoteTab(t)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
                    e.preventDefault();
                    const next = t === 'edit' ? 'preview' : 'edit';
                    const target = e.key === 'Home' ? 'edit' : e.key === 'End' ? 'preview' : next;
                    setNoteTab(target);
                    (e.currentTarget.parentElement?.querySelector(`#note-tab-${target}`) as HTMLElement | null)?.focus();
                  }
                }}
              >
                {t === 'edit' ? 'Edit' : 'Preview'}
              </button>
            ))}
          </div>
        </div>
        {noteTab === 'edit' ? (
          <div role="tabpanel" id="note-panel-edit" aria-labelledby="note-tab-edit">
            <textarea id="bar-note" rows={4} value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={2000} />
          </div>
        ) : (
          <div role="tabpanel" id="note-panel-preview" aria-labelledby="note-tab-preview" class="note-preview" tabIndex={0}>
            {note.trim() ? (
              <div class="note" dangerouslySetInnerHTML={{ __html: renderMarkdown(note) }} />
            ) : (
              <p class="hint">Nothing to preview</p>
            )}
          </div>
        )}
      </div>
      {type === 'counter' && (
        <div class="row">
          <label>
            Start
            <input type="number" value={start} onInput={(e) => setStart(e.currentTarget.value)} />
          </label>
          <label>
            Current
            <input type="number" value={current} onInput={(e) => setCurrent(e.currentTarget.value)} />
          </label>
          <label>
            End
            <input type="number" value={end} onInput={(e) => setEnd(e.currentTarget.value)} />
          </label>
        </div>
      )}
      {type === 'counter' && (
        <label>
          Quick steps
          <input value={steps} onInput={(e) => setSteps(e.currentTarget.value)} />
        </label>
      )}
      {type === 'timer' && (
        <fieldset class="types timer-mode">
          <legend>Timer mode</legend>
          <label class={goalMode ? 'chip on' : 'chip'}>
            <input type="radio" name="timer-mode" checked={goalMode} onChange={() => setGoalMode(true)} />
            Goal timer
          </label>
          <label class={!goalMode ? 'chip on' : 'chip'}>
            <input type="radio" name="timer-mode" checked={!goalMode} onChange={() => setGoalMode(false)} />
            Simple timer
          </label>
        </fieldset>
      )}
      {type === 'timer' && !goalMode && <p class="hint">Counts up from zero with no goal and no alarm.</p>}
      {type === 'timer' && goalMode && (
        <div class="row">
          <label>
            Goal hours
            <input type="number" min={0} value={gh} onInput={(e) => setGh(e.currentTarget.value)} />
          </label>
          <label>
            Minutes
            <input type="number" min={0} max={59} value={gm} onInput={(e) => setGm(e.currentTarget.value)} />
          </label>
          <label>
            Seconds
            <input type="number" min={0} max={59} value={gs} onInput={(e) => setGs(e.currentTarget.value)} />
          </label>
        </div>
      )}
      {type === 'clock' && (
        <div class="row">
          <label>
            Start
            <input type="datetime-local" value={clockStart} onInput={(e) => setClockStart(e.currentTarget.value)} />
          </label>
          <label>
            Due
            <input type="datetime-local" value={clockEnd} onInput={(e) => setClockEnd(e.currentTarget.value)} />
          </label>
        </div>
      )}
      {type === 'pomodoro' && (
        <>
          <div class="row">
            <label>
              Session goal (min)
              <input
                type="number"
                min={1}
                value={pc.dailyGoalMinutes}
                onInput={numP('dailyGoalMinutes')}
                aria-describedby="session-goal-hint"
              />
            </label>
            <label>
              Focus (min)
              <input type="number" min={1} value={pc.focusMin} onInput={numP('focusMin')} />
            </label>
            <label>
              Short break
              <input type="number" min={1} value={pc.shortBreakMin} onInput={numP('shortBreakMin')} />
            </label>
            <label>
              Long break
              <input type="number" min={1} value={pc.longBreakMin} onInput={numP('longBreakMin')} />
            </label>
            <label>
              Long break every
              <input type="number" min={1} value={pc.longBreakEvery} onInput={numP('longBreakEvery')} />
            </label>
          </div>
          <p class="hint" id="session-goal-hint">
            Each session plans this much focus. It is also the daily goal.
          </p>
          <p class="hint">
            Plan for the full goal: {hm(preview.focusMs)} focus in {preview.focusBlocks} session(s), {hm(preview.totalMs)} including breaks.
          </p>
          <label class="check">
            <input type="checkbox" checked={pc.autoStartBreaks} onChange={(e) => setP('autoStartBreaks', e.currentTarget.checked)} />
            Start breaks automatically
          </label>
          <label class="check">
            <input type="checkbox" checked={pc.autoStartFocus} onChange={(e) => setP('autoStartFocus', e.currentTarget.checked)} />
            Start focus sessions automatically after a break
          </label>
          {(['focusEndSound', 'breakEndSound'] as const).map((k) => (
            <div class="row sound-row" key={k}>
              <label>
                {k === 'focusEndSound' ? 'Sound when focus ends' : 'Sound when a break ends'}
                <select value={pc[k]} onChange={(e) => setP(k, e.currentTarget.value as SoundId)}>
                  {SOUNDS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                  <option value="none">None</option>
                </select>
              </label>
              <button
                type="button"
                class="btn"
                disabled={pc[k] === 'none'}
                onClick={() => playSound(pc[k], pc.volume, assetUrl)}
                aria-label={`Preview ${k === 'focusEndSound' ? 'focus-end' : 'break-end'} sound`}
              >
                ▶ Preview
              </button>
            </div>
          ))}
          <label>
            Volume {Math.round(pc.volume * 100)}%
            <input type="range" min={0} max={100} value={Math.round(pc.volume * 100)} onInput={(e) => setP('volume', Number(e.currentTarget.value) / 100)} />
          </label>
          <fieldset class="links">
            <legend>Also add focus time to</legend>
            {offered.length === 0 ? (
              <p class="hint">Add a timer or counter bar to link it here.</p>
            ) : (
              offered.map((b) => {
                const on = pc.linkedBarKeys.includes(b.key);
                return (
                  <label key={b.key} class="check">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) =>
                        setP(
                          'linkedBarKeys',
                          e.currentTarget.checked ? [...pc.linkedBarKeys, b.key] : pc.linkedBarKeys.filter((k) => k !== b.key),
                        )
                      }
                    />
                    {b.name} <span class="hint">({b.type === 'timer' ? 'timer: + focus time' : 'counter: +1 per session'})</span>
                  </label>
                );
              })
            )}
            <p class="hint">
              Archived bars are not credited.
              {archivedLinks.length > 0 && ` Still linked, credited again after restore: ${archivedLinks.map((b) => b.name).join(', ')}.`}
            </p>
          </fieldset>
        </>
      )}
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      <div class="form-actions">
        {bar && onArchive && (
          <button
            type="button"
            class="btn archive"
            onClick={onArchive}
            title="Hide this bar and keep its stats. Restore it from Settings → Archived bars."
          >
            Archive
          </button>
        )}
        <button type="button" class="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" class="btn primary">
          Save
        </button>
      </div>
    </form>
  );
}
