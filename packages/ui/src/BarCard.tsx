import { isSimpleTimer, msToTimeString, renderMarkdown, valueAt, type Bar } from '@progress-tracker/core';
import { ProgressTrack } from './ProgressTrack';

export interface BarCardProps {
  bar: Bar;
  index: number;
  count: number;
  now: number;
  onStep: (delta: number) => void;
  onToggle: () => void;
  onReset: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (to: number) => void;
  onDragStartIndex: (index: number) => void;
  onDropOnIndex: (index: number) => void;
}

const stepLabel = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

export function BarCard(p: BarCardProps) {
  const { bar } = p;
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
      class="card"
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
          {bar.type === 'counter' &&
            bar.steps.map((s) => (
              <button key={s} class="btn" onClick={() => p.onStep(s)} aria-label={`${stepLabel(s)} to ${bar.name}`}>
                {stepLabel(s)}
              </button>
            ))}
          {bar.type === 'timer' && (
            <>
              <button class="btn" onClick={p.onReset} aria-label={`Reset ${bar.name}`}>
                Reset
              </button>
              <button class="btn primary" onClick={p.onToggle} aria-pressed={bar.running}>
                {bar.running ? 'Pause' : 'Start'}
              </button>
            </>
          )}
          <button class="btn icon" onClick={p.onEdit} aria-label={`Edit ${bar.name}`} title="Edit">
            ✎
          </button>
          <button class="btn icon" onClick={p.onDelete} aria-label={`Delete ${bar.name}`} title="Delete">
            ×
          </button>
        </div>
      </header>
      {bar.note && (
        // renderMarkdown never emits raw HTML (markdown-it with html: false) and only allows safe links.
        <div class="note" dangerouslySetInnerHTML={{ __html: renderMarkdown(bar.note) }} />
      )}
      {isSimpleTimer(bar) ? (
        <div class={bar.running ? 'simple-time' : 'simple-time paused'} role="timer" aria-label={`${bar.name} elapsed`}>
          <span class="countdown">{msToTimeString(valueAt(bar, p.now))}</span>
        </div>
      ) : (
        <ProgressTrack bar={bar} now={p.now} />
      )}
    </article>
  );
}
