import { allBarsFocus, barStats, normalizeOrder, type Doc } from '@progress-tracker/core';
import { hm } from './PomodoroCard';

/** Per-bar focus stats plus an informational all-bars total (no goal or streak). */
export function StatsView({ doc, now }: { doc: Doc; now: number }) {
  const bars = normalizeOrder(doc.bars).filter((b) => b.type === 'pomodoro');
  const total = allBarsFocus(doc, now);
  return (
    <section class="card page" aria-labelledby="stats-h">
      <h2 id="stats-h">Focus stats</h2>
      {bars.length === 0 ? (
        <p class="hint">Add a Pomodoro bar to start tracking focus time.</p>
      ) : (
        <table class="stats">
          <thead>
            <tr>
              <th scope="col">Bar</th>
              <th scope="col">Today</th>
              <th scope="col">Last 7 days</th>
              <th scope="col">Streak</th>
              <th scope="col">Best</th>
              <th scope="col">🍅 today / total</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => {
              const s = barStats(doc, b.key, now);
              return (
                <tr key={b.key}>
                  <th scope="row">{b.name}</th>
                  <td>
                    {hm(s.todayMs)} / {hm(s.goalMs)}
                  </td>
                  <td>{hm(s.last7Ms)}</td>
                  <td>{s.streak} d</td>
                  <td>{s.bestStreak} d</td>
                  <td>
                    {s.pomodorosToday} / {s.pomodorosTotal}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All bars</th>
              <td>{hm(total.todayMs)}</td>
              <td>{hm(total.last7Ms)}</td>
              <td colSpan={3} class="hint">
                Informational total — goals and streaks are per bar.
              </td>
            </tr>
          </tfoot>
        </table>
      )}
      <p class="hint">History is kept for 90 days. Times are hours:minutes.</p>
    </section>
  );
}
