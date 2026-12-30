import { allBarsFocus, barStats, normalizeOrder, type Bar, type BarStats, type Doc } from '@progress-tracker/core';
import { useState } from 'preact/hooks';
import { hm } from './PomodoroCard';

const COLS = 7;

const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const dateLabel = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** 30 small columns, one per day, heights relative to the busiest day; goal-met days highlighted. */
function Chart({ s }: { s: BarStats }) {
  const max = Math.max(...s.daily30.map((d) => d.focusMs), 1);
  return (
    <div class="chart30" role="img" aria-label={`Goal met on ${s.goalMetDays30} of the last 30 days`}>
      {s.daily30.map((d) => (
        <span
          key={d.day}
          class={d.met ? 'met' : undefined}
          style={{ height: d.focusMs > 0 ? `max(1px, ${(100 * d.focusMs) / max}%)` : '0' }}
          title={`${dayLabel(d.day)}: ${hm(d.focusMs)}${d.met ? ' ✔' : ''}`}
        />
      ))}
    </div>
  );
}

interface RowProps {
  bar: Bar;
  s: BarStats;
  open: boolean;
  onToggle: () => void;
  onRestore?: () => void;
  onDelete?: () => void;
}

function BarRows({ bar, s, open, onToggle, onRestore, onDelete }: RowProps) {
  const archived = bar.archivedAt !== undefined;
  const detailsId = `stats-details-${bar.key}`;
  const metToday = s.goalMs > 0 && s.todayMs >= s.goalMs;
  return (
    <tbody class={archived ? 'archived' : undefined}>
      <tr>
        <th scope="row">
          <button class="expander" aria-expanded={open} aria-controls={detailsId} onClick={onToggle}>
            <span aria-hidden="true">{open ? '▾' : '▸'}</span> {bar.name}
          </button>
        </th>
        <td title={`Goal ${hm(s.goalMs)}`}>
          {hm(s.todayMs)}
          {metToday && (
            <span class="met-mark" aria-label=" goal met">
              {' '}✔
            </span>
          )}
        </td>
        <td>{hm(s.last7Ms)}</td>
        <td>{hm(s.last30Ms)}</td>
        <td>{s.streak} d</td>
        <td class="col-best">{s.bestStreak} d</td>
        <td>
          {s.pomodorosToday} / {s.pomodoros30}
        </td>
      </tr>
      {open && (
        <tr class="details" id={detailsId}>
          <td colSpan={COLS}>
            <p>
              Goal met {s.goalMetDays30}/30 days · avg {hm(s.avg30Ms)} · goal {hm(s.goalMs)} · best {s.bestStreak} d
            </p>
            <p>
              🍅 today {s.pomodorosToday} · 30 d {s.pomodoros30}
            </p>
            <Chart s={s} />
            {archived && (
              <div class="details-actions">
                <span class="hint">Archived {dateLabel(bar.archivedAt!)}</span>
                <button class="btn" onClick={onRestore} aria-label={`Restore ${bar.name}`}>
                  Restore
                </button>
                <button class="btn danger" onClick={onDelete} aria-label={`Delete ${bar.name} permanently`}>
                  Delete permanently
                </button>
              </div>
            )}
          </td>
        </tr>
      )}
    </tbody>
  );
}

function TotalRow({ label, t }: { label: string; t: ReturnType<typeof allBarsFocus> }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{hm(t.todayMs)}</td>
      <td>{hm(t.last7Ms)}</td>
      <td>{hm(t.last30Ms)}</td>
      <td colSpan={3} />
    </tr>
  );
}

export interface StatsViewProps {
  doc: Doc;
  now: number;
  onRestoreBar?: (key: string) => void;
  onDeleteBar?: (bar: Bar) => void;
}

/** Per-bar focus stats with expandable details, archived bars, and informational totals. */
export function StatsView({ doc, now, onRestoreBar, onDeleteBar }: StatsViewProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  const pomodoros = normalizeOrder(doc.bars).filter((b) => b.type === 'pomodoro');
  const active = pomodoros.filter((b) => b.archivedAt === undefined);
  const archived = pomodoros.filter((b) => b.archivedAt !== undefined);
  const hasTimers = doc.bars.some((b) => b.type === 'timer');
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const rows = (list: Bar[]) =>
    list.map((b) => (
      <BarRows
        key={b.key}
        bar={b}
        s={barStats(doc, b.key, now)}
        open={open.has(b.key)}
        onToggle={() => toggle(b.key)}
        onRestore={() => onRestoreBar?.(b.key)}
        onDelete={() => onDeleteBar?.(b)}
      />
    ));

  return (
    <section class="card page" aria-labelledby="stats-h">
      <h2 id="stats-h">Focus stats</h2>
      {pomodoros.length === 0 ? (
        <p class="hint">
          {hasTimers
            ? 'Stats count Pomodoro focus only, so timers have no stats of their own. Add a Pomodoro bar to track focus time; you can link your timers to it so they receive its focus time too.'
            : 'Add a Pomodoro bar to start tracking focus time.'}
        </p>
      ) : (
        <div class="stats-wrap">
          <table class="stats">
            <thead>
              <tr>
                <th scope="col">Bar</th>
                <th scope="col">Today</th>
                <th scope="col" title="Last 7 days">7 d</th>
                <th scope="col" title="Last 30 days">30 d</th>
                <th scope="col">Streak</th>
                <th scope="col" class="col-best">Best</th>
                <th scope="col" title="Pomodoros today / last 30 days">🍅 today / 30 d</th>
              </tr>
            </thead>
            {active.length ? (
              rows(active)
            ) : (
              <tbody>
                <tr>
                  <td colSpan={COLS} class="hint">
                    No active Pomodoro bars.
                  </td>
                </tr>
              </tbody>
            )}
            {archived.length > 0 && (
              <tbody class="archived-toggle">
                <tr>
                  <th scope="rowgroup" colSpan={COLS}>
                    <button class="expander" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
                      <span aria-hidden="true">{showArchived ? '▾' : '▸'}</span> Archived ({archived.length})
                    </button>
                  </th>
                </tr>
              </tbody>
            )}
            {showArchived && rows(archived)}
            <tfoot>
              {archived.length > 0 ? (
                <>
                  <TotalRow label="All bars (active)" t={allBarsFocus(doc, now)} />
                  <TotalRow label="All bars (active + archived)" t={allBarsFocus(doc, now, { includeArchived: true })} />
                </>
              ) : (
                <TotalRow label="All bars" t={allBarsFocus(doc, now)} />
              )}
            </tfoot>
          </table>
        </div>
      )}
      <p class="hint">
        Stats count Pomodoro focus only. Timers linked to a Pomodoro bar receive its focus time but have no stats of their
        own. Totals are informational — goals and streaks are per bar. History is kept for 90 days. Times are hours:minutes.
      </p>
    </section>
  );
}
