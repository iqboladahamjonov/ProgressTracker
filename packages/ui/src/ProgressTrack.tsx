import { barPercentile, formatClock, formatProgress, msToTimeString, valueAt, type Bar } from '@progress-tracker/core';

function rangeLabel(bar: Bar, v: number): string {
  if (bar.type === 'clock') return formatClock(v);
  if (bar.type === 'timer') return msToTimeString(Math.max(0, v));
  return String(v);
}

/** Thick bar with the value label riding the fill edge, start/end labels underneath. */
export function ProgressTrack({ bar, now }: { bar: Bar; now: number }) {
  const value = valueAt(bar, now);
  const { percentile, overextend } = barPercentile(bar, now);
  const label = formatProgress(value, bar.type);
  const pct = Math.round(percentile * 10) / 10;
  const labelInside = pct >= 18;
  return (
    <div class="track-wrap">
      <div
        class={`track${overextend ? ' over' : ''}${bar.running && bar.type === 'timer' ? ' running' : ''}`}
        role="progressbar"
        aria-label={bar.name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentile)}
        aria-valuetext={`${label} (${Math.round(percentile)}%)${overextend ? ', outside range' : ''}`}
      >
        <div class="fill" style={{ width: `${pct}%` }} />
        <span
          class={`value${labelInside ? ' inside' : ' outside'}`}
          style={{ left: `${pct}%` }}
          aria-hidden="true"
        >
          {label}
        </span>
      </div>
      <div class="range" aria-hidden="true">
        <span>{rangeLabel(bar, bar.start)}</span>
        <span>{rangeLabel(bar, bar.end)}</span>
      </div>
    </div>
  );
}
