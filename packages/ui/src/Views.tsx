import {
  importInto,
  isArchived,
  normalizeOrder,
  parseDoc,
  serializeDoc,
  SchemaError,
  type Bar,
  type Doc,
  type Settings,
} from '@progress-tracker/core';
import { useEffect, useState } from 'preact/hooks';
import type { Platform } from './platform';
import { SyncSettings } from './SyncSettings';

export function SettingsView({
  doc,
  platform,
  onSettings,
  onReplaceDoc,
  onRestoreBar,
  onDeleteBar,
}: {
  doc: Doc;
  platform: Platform;
  onSettings: (s: Settings) => void;
  onReplaceDoc: (d: Doc) => void;
  onRestoreBar?: (key: string) => void;
  onDeleteBar?: (bar: Bar) => void;
}) {
  const archived = normalizeOrder(doc.bars).filter(isArchived);
  const s = doc.settings;
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const exportJson = () => {
    const blob = new Blob([serializeDoc(doc)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `progress-tracker-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imported = parseDoc(await file.text());
      const next = importInto(doc, imported, mode);
      onReplaceDoc(next);
      setMsg({ ok: true, text: `Imported ${imported.bars.length} bar(s) (${mode}).` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof SchemaError ? e.message : 'Could not read that file.' });
    }
  };

  return (
    <section class="card page" aria-labelledby="settings-h">
      <h2 id="settings-h">Settings</h2>
      <label>
        Theme
        <select value={s.theme} onChange={(e) => onSettings({ ...s, theme: e.currentTarget.value as Settings['theme'] })}>
          <option value="system">Match system</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <label class="check">
        <input
          type="checkbox"
          checked={s.notifications}
          onChange={(e) => onSettings({ ...s, notifications: e.currentTarget.checked })}
        />
        Notify me when a timer or due date is reached
      </label>
      {platform.supportsToolbarSetting && (
        <label>
          Toolbar click opens
          <select
            value={s.toolbarClick}
            onChange={(e) => onSettings({ ...s, toolbarClick: e.currentTarget.value as Settings['toolbarClick'] })}
          >
            <option value="sidePanel">Side panel</option>
            <option value="popup">Popup</option>
          </select>
        </label>
      )}
      {platform.sync && <SyncSettings client={platform.sync} />}
      {platform.getShortcuts && <Shortcuts platform={platform} />}
      <h3 id="archived-h">Archived bars</h3>
      {archived.length === 0 ? (
        <p class="hint">No archived bars. Archive a bar from its editor to hide it and keep its stats.</p>
      ) : (
        <ul class="archived-list" aria-labelledby="archived-h">
          {archived.map((b) => (
            <li key={b.key}>
              <span class="archived-name">
                {b.name} <span class="hint">· {TYPE_LABEL[b.type]} · archived {fmtDate(b.archivedAt!)}</span>
              </span>
              <span class="archived-actions">
                <button class="btn" onClick={() => onRestoreBar?.(b.key)} aria-label={`Restore ${b.name}`}>
                  Restore
                </button>
                <button class="btn danger" onClick={() => onDeleteBar?.(b)} aria-label={`Delete ${b.name} permanently`}>
                  Delete permanently
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <h3>Backup</h3>
      <p class="hint">Export your bars as JSON, or import an export (also accepts the original progress-timer format).</p>
      <div class="form-actions start">
        <button class="btn" onClick={exportJson}>
          Export JSON
        </button>
        <label class="btn file">
          Import JSON…
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              void importFile(e.currentTarget.files?.[0]);
              e.currentTarget.value = '';
            }}
          />
        </label>
      </div>
      <fieldset class="types">
        <legend>When importing</legend>
        <label class={mode === 'merge' ? 'chip on' : 'chip'}>
          <input type="radio" name="imode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
          Merge (newer copy wins)
        </label>
        <label class={mode === 'replace' ? 'chip on' : 'chip'}>
          <input type="radio" name="imode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
          Replace everything
        </label>
      </fieldset>
      {msg && (
        <p class={msg.ok ? 'ok' : 'error'} role={msg.ok ? 'status' : 'alert'}>
          {msg.text}
        </p>
      )}
    </section>
  );
}

const TYPE_LABEL: Record<Bar['type'], string> = { counter: 'Counter', clock: 'Due date', timer: 'Timer', pomodoro: 'Pomodoro' };
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function Shortcuts({ platform }: { platform: Platform }) {
  const [list, setList] = useState<Array<{ name: string; description: string; shortcut: string }> | null>(null);
  useEffect(() => {
    void platform.getShortcuts?.().then(setList);
  }, [platform]);
  return (
    <>
      <h3>Keyboard shortcuts</h3>
      {list?.length ? (
        <ul class="shortcuts">
          {list.map((c) => (
            <li key={c.name}>
              <span>{c.description}</span>{' '}
              {c.shortcut ? <kbd>{c.shortcut}</kbd> : <em class="error">No shortcut set — assign one</em>}
            </li>
          ))}
        </ul>
      ) : (
        <p class="hint">Loading…</p>
      )}
      {platform.openShortcuts && (
        <button class="btn" onClick={platform.openShortcuts}>
          Change shortcuts…
        </button>
      )}
    </>
  );
}

export function HelpView() {
  return (
    <section class="card page prose" aria-labelledby="help-h">
      <h2 id="help-h">Help</h2>
      <h3>Counter</h3>
      <p>
        Tracks a number between a start and an end — words written, pages read, items collected. Use the quick-step
        buttons (−50 … +50 by default; change them in the editor) or type a value in the editor.
      </p>
      <h3>Due date</h3>
      <p>
        Shows how much time has passed between a start and a due date. It fills by itself as real time passes.
      </p>
      <h3>Timer</h3>
      <p>
        A stopwatch. Start and pause as you work; time keeps counting even when the panel is closed or the browser
        restarts. Reset sets it back to zero. Pick a mode in the editor: a <strong>Goal timer</strong> fills a bar toward
        a goal duration (1 hour by default) and notifies you when it's reached; a <strong>Simple timer</strong> just
        counts up, with no goal, bar or alarm. You can switch modes at any time without losing the time already counted.
        Timers aren't included in Stats, so a timer left running by mistake can't distort your focus history.
      </p>
      <h3>Notes</h3>
      <p>
        Every bar can have a note written in Markdown, like a README file: headings, <strong>**bold**</strong>,{' '}
        <em>*italic*</em>, ~~strikethrough~~, lists and task lists (<code>- [ ]</code>), tables, quotes, code and links.
        Use the Preview tab in the editor to see how it looks. Images are shown as their description text, and links open
        in a new tab.
      </p>
      <h3>Pomodoro</h3>
      <p>
        Set a session goal (for example 2 hours) and the bar splits it into 25-minute focus sessions with 5-minute breaks
        and a 15-minute long break after every fourth session (all adjustable). The same goal is your daily goal: only
        focus time counts toward it; breaks and pauses don't. Each Pomodoro bar has its own goal, streak and history. The
        background moves to the next phase, notifies you and plays the sound you picked even when the panel is closed. Use
        Skip to end a phase early, ±1 to adjust it, and Reset to start the whole session again (focus already done stays
        counted). If you use Progress Tracker on several browsers or computers, sounds and notifications come from the one
        where you last pressed a Pomodoro button.
      </p>
      <h3>Archive</h3>
      <p>
        Done with a bar but want to keep its stats? Open its editor and press Archive. An archived bar is paused and hidden
        from the main list; it gets no alarms, notifications, badge or keyboard commands, and linked Pomodoro bars stop
        adding time to it. Its focus history stays in Stats under “Archived”. Restore it, or delete it permanently, from
        Settings → Archived bars (or from its Stats details).
      </p>
      <h3>Stats</h3>
      <p>
        Stats show each Pomodoro bar's focus today, over the last 7 and 30 days, its current and best streak of goal-met
        days, and pomodoros today and over 30 days. Expand a row for its 30-day chart and averages. Only Pomodoro focus is
        counted: timers have no stats of their own (a timer left running would distort them), but timers linked to a
        Pomodoro bar receive its focus time.
      </p>
      <h3>Colours</h3>
      <p>A red bar means the value is outside its range — past the goal, or before the start.</p>
      <h3>Sync and backup</h3>
      <p>
        By default, bars sync through your browser's own sync: between Chrome browsers signed in to the same Google
        account, or between Edge browsers signed in to the same Microsoft account. If that storage is full they are kept on
        this device only. "Force Sync" re-reads and merges the copies. Use Settings → Export for a backup file.
      </p>
      <h3>Sync across devices (optional)</h3>
      <p>
        Turn it on in Settings to share bars and focus history between Chrome, Edge and other computers. You sign in with
        an emailed link and choose a sync passphrase. Everything is encrypted on your device before upload; the sync
        service only stores your email address, encrypted data and timestamps. Keep your recovery key safe: without the
        passphrase or the recovery key, nobody can read the synced copy — not even the developer. Data on your devices is
        never deleted by sync settings.
      </p>
      <h3>About</h3>
      <p>
        Progress Tracker started as a rebuild of{' '}
        <a href="https://github.com/organisciak/progress-timer" target="_blank" rel="noopener noreferrer">
          progress-timer
        </a>{' '}
        by Peter Organisciak, which is no longer maintained, used under the MIT License. Your data stays in your browser
        unless you turn on end-to-end encrypted sync. Sounds by universfield and transcendedlifting on Pixabay (Pixabay
        Content License).
      </p>
    </section>
  );
}

export function TipsView() {
  return (
    <section class="card page prose" aria-labelledby="tips-h">
      <h2 id="tips-h">Tips</h2>
      <ul>
        <li>Count down instead of up: make a counter's start larger than its end.</li>
        <li>Reorder bars by dragging the ⠿ handle, or focus it and press ↑ / ↓.</li>
        <li>Notes support Markdown: headings, **bold**, *italic*, lists, task lists, tables, code and links.</li>
        <li>Keep a "Time until due date" bar for every deadline this month.</li>
        <li>Open the full-page view from the ⤢ button for a bigger layout.</li>
        <li>Deleted a bar by mistake? Press Undo within 5 seconds.</li>
        <li>Finished a project? Archive its bars from the editor to hide them and keep their stats.</li>
        <li>Link a Pomodoro bar to one or more timers or counters to log every focus session there too.</li>
        <li>Use the keyboard shortcuts (Settings) to start, pause or skip without opening the panel.</li>
      </ul>
    </section>
  );
}
