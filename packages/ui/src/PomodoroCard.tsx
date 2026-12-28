import {
  barStats,
  currentSegment,
  phaseElapsed,
  phaseRemaining,
  planTotals,
  renderMarkdown,
  type Bar,
  type Doc,
  type PomodoroState,
} from '@progress-tracker/core';
import { useState } from 'preact/hooks';

const pad = (n: number) => String(n).padStart(2, '0');
/** 1500000 → "25:00", 3723000 → "1:02:03" */
export function clock(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
/** ms → "1:30" (hours:minutes) */
export function hm(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  return `${Math.floor(min / 60)}:${pad(min % 60)}`;
}

export function phaseLabel(st: PomodoroState): string {
  const seg = currentSegment(st);
  const focusTotal = st.plan.filter((s) => s.kind === 'focus').length;
  if (st.status === 'complete') return 'Session complete';
  if (!seg) return 'Goal met for today — start an extra session';
  const kindLabel =
    seg.kind === 'focus'
      ? `Focus ${st.plan.slice(0, st.index + 1).filter((s) => s.kind === 'focus').length} of ${focusTotal}`
      : seg.kind === 'short'
        ? 'Short Break'
        : 'Long Break';
  if (st.status === 'idle') return `Ready · ${kindLabel}`;
  if (st.status === 'paused') return `${kindLabel} · Paused`;
  if (st.status === 'waiting') return `Up next: ${kindLabel}`;
  return kindLabel;
}

export interface PomodoroCardProps {
  bar: Bar;
  doc: Doc;
  index: number;
  count: number;
  now: number;
  onToggle: () => void;
  onSkip: () => void;
  onReset: () => void;
  onAdjust: (deltaMin: number) => void;
  onGoal: (minutes: number) => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (to: number) => void;
  onDragStartIndex: (index: number) => void;
  onDropOnIndex: (index: number) => void;
}

/** Segmented session track, big countdown, phase controls and today's goal progress. */
export function PomodoroCard(p: PomodoroCardProps) {
  const { bar, now } = p;
  const data = bar.pomodoro!;
  const st = data.state;
  const seg = currentSegment(st);
  const totals = planTotals(st.plan);
  const elapsed = phaseElapsed(st, now);
  const before = st.plan.slice(0, st.index).reduce((s, x) => s + x.ms, 0);
  const position = totals.totalMs ? Math.min(100, (100 * (before + (st.status === 'complete' ? 0 : elapsed))) / totals.totalMs) : 0;
  const stats = barStats(p.doc, bar.key, now);
  const goalPct = stats.goalMs ? Math.min(100, (100 * stats.todayMs) / stats.goalMs) : 0;
  const goalMet = stats.goalMs > 0 && stats.todayMs >= stats.goalMs;
  const [goalOpen, setGoalOpen] = useState(false);
  const label = phaseLabel(st);
  const running = st.status === 'running';
  const startLabel = running ? 'Pause' : st.status === 'paused' ? 'Resume' : 'Start';

  const onHandleKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowUp' && p.index > 0) {
      e.preventDefault();
      p.onMove(p.index - 1);
    } else if (e.key === 'ArrowDown' && p.index < p.count - 1) {
      e.preventDefault();
      p.onMove(p.index + 1);
    }
  };

  return (
    <article
      class={`card pomo phase-${seg?.kind ?? 'none'} status-${st.status}`}
      data-key={bar.key}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        p.onDropOnIndex(p.index);
      }}
    >
      <header class="card-head">
        <button
          class="handle"
          draggable
          title="Drag, or focus and press ↑ / ↓ to reorder"
          aria-label={`Reorder ${bar.name}. Position ${p.index + 1} of ${p.count}. Use arrow keys to move.`}
          onKeyDown={onHandleKey}
          onDragStart={(e) => {
            e.dataTransfer?.setData('text/plain', bar.key);
            p.onDragStartIndex(p.index);
          }}
        >
          ⠿
        </button>
        <h2 class="name">{bar.name}</h2>
        <div class="actions">
          <button class="btn" onClick={() => setGoalOpen((o) => !o)} aria-expanded={goalOpen}>
            Goal
          </button>
          <button class="btn icon" onClick={p.onEdit} aria-label={`Edit ${bar.name}`} title="Edit">
            ✎
          </button>
          <button class="btn icon" onClick={p.onDelete} aria-label={`Delete ${bar.name}`} title="Delete">
            ×
          </button>
        </div>
      </header>
      {bar.note && <div class="note" dangerouslySetInnerHTML={{ __html: renderMarkdown(bar.note) }} />}

      {goalOpen && (
        <GoalDialog
          minutes={data.config.dailyGoalMinutes}
          onCancel={() => setGoalOpen(false)}
          onSave={(m) => {
            p.onGoal(m);
            setGoalOpen(false);
          }}
        />
      )}

      <div class="pomo-main">
        <div class="pomo-time">
          <span class="phase" aria-hidden="true">
            {label}
          </span>
          <span class="countdown" role="timer" aria-label={`${label}: ${clock(seg ? seg.ms - elapsed : 0)} left`}>
            {clock(seg ? phaseRemaining(st, now) : 0)}
          </span>
        </div>
        <div class="pomo-controls">
          <button class="btn" onClick={() => p.onAdjust(-1)} disabled={!seg || st.status === 'complete'} aria-label="One minute less">
            −1
          </button>
          <button class="btn" onClick={() => p.onAdjust(1)} disabled={!seg || st.status === 'complete'} aria-label="One minute more">
            +1
          </button>
          <button class="btn" onClick={p.onSkip} disabled={st.status === 'idle' || st.status === 'complete'}>
            Skip
          </button>
          <button class="btn" onClick={p.onReset}>
            Reset
          </button>
          <button class="btn primary" onClick={p.onToggle} aria-pressed={running}>
            {startLabel}
          </button>
        </div>
      </div>
      <span class="sr-only" aria-live="polite">
        {label}
      </span>

      <div class="segments" aria-hidden="true">
        {st.plan.map((s, i) => (
          <div
            key={i}
            class={`seg ${s.kind}${i < st.index || st.status === 'complete' ? ' done' : ''}${i === st.index && st.status !== 'complete' ? ' current' : ''}`}
            style={{ flexGrow: s.ms }}
            title={`${s.kind === 'focus' ? 'Focus' : s.kind === 'short' ? 'Short break' : 'Long break'} ${Math.round(s.ms / 60000)} min`}
          />
        ))}
        {st.plan.length > 0 && <div class="marker" style={{ left: `${position}%` }} />}
      </div>
      <div class="range">
        <span>
          Plan: {hm(totals.focusMs)} focus · {hm(totals.totalMs)} total
        </span>
        <span>
          {goalMet ? '✓ Goal met' : `${hm(Math.max(0, stats.goalMs - stats.todayMs))} to go`}
          {stats.streak > 0 && ` · ${stats.streak}-day streak`}
        </span>
      </div>

      <div class="goal-track">
        <div
          class={`track thin${goalMet ? ' met' : ''}`}
          role="progressbar"
          aria-label={`${bar.name}: today's focus`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(goalPct)}
          aria-valuetext={`Today ${hm(stats.todayMs)} of ${hm(stats.goalMs)}`}
        >
          <div class="fill" style={{ width: `${goalPct}%` }} />
        </div>
        <div class="range">
          <span>
            Today {hm(stats.todayMs)} / {hm(stats.goalMs)}
          </span>
          <span>{stats.pomodorosToday} 🍅</span>
        </div>
      </div>
    </article>
  );
}

/** "I want to focus for a total of…" with hour/minute steppers. */
export function GoalDialog({ minutes, onSave, onCancel }: { minutes: number; onSave: (m: number) => void; onCancel: () => void }) {
  const [h, setH] = useState(Math.floor(minutes / 60));
  const [m, setM] = useState(minutes % 60);
  const total = h * 60 + m;
  const stepH = (d: number) => setH((x) => Math.max(0, Math.min(23, x + d)));
  const stepM = (d: number) => {
    let next = m + d;
    let hours = h;
    if (next >= 60) {
      next -= 60;
      hours = Math.min(23, hours + 1);
    } else if (next < 0) {
      if (hours > 0) {
        next += 60;
        hours -= 1;
      } else next = 0;
    }
    setH(hours);
    setM(next);
  };
  return (
    <div class="goal-dialog" role="group" aria-label="Daily focus goal">
      <p class="goal-q">I want to focus for a total of…</p>
      <div class="steppers">
        <div class="stepper">
          <button class="btn" onClick={() => stepH(-1)} aria-label="One hour less">
            −
          </button>
          <span class="num" aria-live="polite">
            {h}
            <small>Hours</small>
          </span>
          <button class="btn" onClick={() => stepH(1)} aria-label="One hour more">
            +
          </button>
        </div>
        <div class="stepper">
          <button class="btn" onClick={() => stepM(-5)} aria-label="Five minutes less">
            −
          </button>
          <span class="num" aria-live="polite">
            {pad(m)}
            <small>Minutes</small>
          </span>
          <button class="btn" onClick={() => stepM(5)} aria-label="Five minutes more">
            +
          </button>
        </div>
      </div>
      <p class="hint">Every focus session on this bar today adds up. Breaks and pauses don't count.</p>
      <div class="form-actions">
        <button class="btn" onClick={onCancel}>
          Cancel
        </button>
        <button class="btn primary" disabled={total < 1} onClick={() => onSave(total)}>
          Set goal
        </button>
      </div>
    </div>
  );
}
