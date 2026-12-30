import {
  adjustPhase,
  advanceAll,
  configurePomodoro,
  clearMarker,
  archiveBar,
  deleteBarWithMarker,
  isArchived,
  restoreBar,
  emptyDoc,
  isTemporal,
  putHistory,
  resetPomodoro,
  takeHistory,
  type BarHistory,
  skipPhase,
  togglePomodoro,
  type PomodoroResult,
  moveBar,
  normalizeOrder,
  resetTimer,
  stepCounter,
  toggleTimer,
  type Bar,
  type Doc,
  type Settings,
  type StorageAdapter,
} from '@progress-tracker/core';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { BarCard } from './BarCard';
import { BarEditor } from './BarEditor';
import { PomodoroCard } from './PomodoroCard';
import { StatsView } from './StatsView';
import type { Platform, SyncStatus } from './platform';
import { useNow } from './util';
import { HelpView, SettingsView, TipsView } from './Views';

type Page = 'bars' | 'stats' | 'settings' | 'help' | 'tips';

export interface AppProps {
  adapter: StorageAdapter;
  platform: Platform;
}

function applyTheme(theme: Settings['theme']) {
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
}

export function App({ adapter, platform }: AppProps) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [page, setPage] = useState<Page>('bars');
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [undo, setUndo] = useState<{ bar: Bar; index: number; history: BarHistory } | null>(null);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  useEffect(() => {
    if (!platform.sync) return;
    void platform.sync.getStatus().then(setSyncStatus);
    return platform.sync.subscribe((s) => {
      setSyncStatus(s);
      setSyncMsg('');
    });
  }, [platform]);
  const crossDevice = syncStatus?.phase === 'ready';
  const [loadError, setLoadError] = useState('');
  const dragFrom = useRef<number | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    let alive = true;
    adapter
      .load()
      .then((d) => alive && setDoc(d))
      .catch((e: unknown) => {
        setLoadError(e instanceof Error ? e.message : String(e));
        setDoc(emptyDoc());
      });
    const off = adapter.subscribe((d) => setDoc(d));
    return () => {
      alive = false;
      off();
    };
  }, [adapter]);

  useEffect(() => {
    if (doc) applyTheme(doc.settings.theme);
  }, [doc?.settings.theme]);

  const bars = doc ? normalizeOrder(doc.bars) : [];
  const now = useNow(bars.some(isTemporal));
  // Time-driven Pomodoro phase changes are displayed here but persisted only by the background
  // (so each phase end produces exactly one notification and sound).
  const view = doc ? advanceAll(doc, now).doc : null;
  // The main list shows active bars only; archived bars live in Settings and Stats.
  const viewBars = view ? normalizeOrder(view.bars).filter((b) => !isArchived(b)) : [];
  const activeBars = bars.filter((b) => !isArchived(b));

  const commit = useCallback(
    (next: Doc) => {
      setDoc(next);
      void adapter.save(next).catch((e: unknown) => setSyncMsg(e instanceof Error ? e.message : 'Save failed'));
    },
    [adapter],
  );

  if (!doc) return <div class="loading">Loading…</div>;

  const setBars = (next: Bar[]) => commit({ ...doc, bars: next });
  const replaceBar = (bar: Bar) => setBars(bars.map((b) => (b.key === bar.key ? bar : b)));
  const saveSettings = (settings: Settings) => {
    commit({ ...doc, settings });
    platform.applySettings?.(settings);
  };

  // Every Pomodoro action carries this device's id: it becomes the bar's controlling device.
  const dev = platform.deviceId;
  const pomo = (fn: (d: Doc, key: string, now: number, dev?: string) => PomodoroResult, key: string) =>
    commit(fn(doc, key, Date.now(), dev).doc);

  const remove = (bar: Bar) => {
    const index = bars.findIndex((b) => b.key === bar.key);
    if (index < 0) return;
    // A deletion marker is recorded at once, so other copies (sync, Force Sync, merge imports)
    // can't bring the bar back. Undo restores it as a newer edit, which beats the marker.
    setUndo({ bar, index, history: takeHistory(doc, bar.key) });
    commit(deleteBarWithMarker(doc, bar.key, Date.now()));
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  };
  const undoDelete = () => {
    if (!undo) return;
    const list = bars.filter((b) => b.key !== undo.bar.key);
    list.splice(undo.index, 0, { ...undo.bar, updatedAt: Date.now() });
    const restored = clearMarker({ ...doc, bars: list.map((b, i) => ({ ...b, order: i })) }, undo.bar.key);
    commit(putHistory(restored, undo.bar.key, undo.history));
    setUndo(null);
  };
  const archive = (key: string) => {
    commit(archiveBar(doc, key, Date.now(), dev));
    setEditing(null);
  };
  const unarchive = (key: string) => commit(restoreBar(doc, key, Date.now()));
  /** Move within the active list; archived bars keep their place in the full order. */
  const moveActive = (from: number, to: number) => {
    const a = activeBars[from];
    const b = activeBars[to];
    if (!a || !b) return;
    setBars(moveBar(bars, bars.indexOf(a), bars.indexOf(b), Date.now()));
  };

  const forceSync = async () => {
    setSyncMsg('Syncing…');
    try {
      const { doc: merged, message } = await adapter.forceSync();
      setDoc(merged);
      setSyncMsg(message);
      if (crossDevice) {
        await platform.sync!.syncNow();
        setSyncMsg('');
      }
    } catch (e) {
      setSyncMsg(e instanceof Error ? e.message : 'Sync failed');
    }
  };

  const nav = (p: Page) => {
    setPage(p);
    setEditing(null);
  };

  return (
    <div class={`app view-${platform.view}`}>
      <header class="topbar">
        <nav class="menu" aria-label="Main">
          <button
            class="link"
            onClick={() => {
              setPage('bars');
              setEditing('new');
            }}
          >
            Add bar
          </button>
          <button class="link" aria-current={page === 'stats' ? 'page' : undefined} onClick={() => nav('stats')}>
            Stats
          </button>
          <button class="link" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => nav('settings')}>
            Settings
          </button>
        </nav>
        <h1>
          <button class="title" onClick={() => nav('bars')}>
            Progress Tracker
          </button>
        </h1>
        <nav class="menu" aria-label="Info">
          <button class="link" aria-current={page === 'help' ? 'page' : undefined} onClick={() => nav('help')}>
            Help
          </button>
          <button class="link" aria-current={page === 'tips' ? 'page' : undefined} onClick={() => nav('tips')}>
            Tips
          </button>
          {platform.openSidePanel && (
            <button class="link icon" onClick={platform.openSidePanel} title="Open side panel" aria-label="Open side panel">
              ◧
            </button>
          )}
          {platform.openTab && (
            <button class="link icon" onClick={platform.openTab} title="Open in a tab" aria-label="Open in a tab">
              ⤢
            </button>
          )}
        </nav>
      </header>

      <main class="content">
        {loadError && (
          <p class="error" role="alert">
            Could not load saved bars: {loadError}
          </p>
        )}
        {page === 'settings' && (
          <SettingsView
            doc={doc}
            platform={platform}
            onSettings={saveSettings}
            onReplaceDoc={commit}
            onRestoreBar={unarchive}
            onDeleteBar={remove}
          />
        )}
        {page === 'stats' && view && <StatsView doc={view} now={now} onRestoreBar={unarchive} onDeleteBar={remove} />}
        {page === 'help' && <HelpView />}
        {page === 'tips' && <TipsView />}
        {page === 'bars' && (
          <>
            {viewBars.map((bar, index) =>
              editing === bar.key ? (
                <BarEditor
                  key={bar.key}
                  bar={bars.find((b) => b.key === bar.key) ?? bar}
                  bars={bars}
                  assetUrl={platform.assetUrl}
                  order={bar.order}
                  onArchive={() => archive(bar.key)}
                  onCancel={() => setEditing(null)}
                  onSave={(b) => {
                    const old = bars.find((x) => x.key === b.key);
                    if (b.type === 'pomodoro' && old?.type === 'pomodoro' && b.pomodoro) {
                      // Keep the running session; apply name/note, then the new configuration.
                      const renamed = { ...doc, bars: bars.map((x) => (x.key === b.key ? { ...x, name: b.name, note: b.note, updatedAt: b.updatedAt } : x)) };
                      commit(configurePomodoro(renamed, b.key, b.pomodoro.config, Date.now(), dev).doc);
                    } else replaceBar(b);
                    setEditing(null);
                  }}
                />
              ) : bar.type === 'pomodoro' && bar.pomodoro && view ? (
                <PomodoroCard
                  key={bar.key}
                  bar={bar}
                  doc={view}
                  index={index}
                  count={viewBars.length}
                  now={now}
                  onToggle={() => pomo(togglePomodoro, bar.key)}
                  onSkip={() => pomo(skipPhase, bar.key)}
                  onReset={() => pomo(resetPomodoro, bar.key)}
                  onAdjust={(d) => pomo((x, k, t, v) => adjustPhase(x, k, d, t, v), bar.key)}
                  onGoal={(minutes) =>
                    pomo((x, k, t, v) => configurePomodoro(x, k, { ...bar.pomodoro!.config, dailyGoalMinutes: minutes }, t, v), bar.key)
                  }
                  onEdit={() => setEditing(bar.key)}
                  onDelete={() => remove(bars.find((b) => b.key === bar.key) ?? bar)}
                  onMove={(to) => {
                    moveActive(index, to);
                    requestAnimationFrame(() =>
                      document.querySelector<HTMLButtonElement>(`[data-key="${bar.key}"] .handle`)?.focus(),
                    );
                  }}
                  onDragStartIndex={(i) => (dragFrom.current = i)}
                  onDropOnIndex={(i) => {
                    if (dragFrom.current !== null) moveActive(dragFrom.current, i);
                    dragFrom.current = null;
                  }}
                />
              ) : (
                <BarCard
                  key={bar.key}
                  bar={bar}
                  index={index}
                  count={viewBars.length}
                  now={now}
                  onStep={(d) => replaceBar(stepCounter(bar, d, Date.now()))}
                  onToggle={() => replaceBar(toggleTimer(bar, Date.now()))}
                  onReset={() => replaceBar(resetTimer(bar, Date.now()))}
                  onEdit={() => setEditing(bar.key)}
                  onDelete={() => remove(bar)}
                  onMove={(to) => {
                    moveActive(index, to);
                    // keep keyboard focus on the moved handle
                    requestAnimationFrame(() =>
                      document.querySelector<HTMLButtonElement>(`[data-key="${bar.key}"] .handle`)?.focus(),
                    );
                  }}
                  onDragStartIndex={(i) => (dragFrom.current = i)}
                  onDropOnIndex={(i) => {
                    if (dragFrom.current !== null) moveActive(dragFrom.current, i);
                    dragFrom.current = null;
                  }}
                />
              ),
            )}
            {editing === 'new' ? (
              <BarEditor
                order={bars.length}
                bars={bars}
                assetUrl={platform.assetUrl}
                onCancel={() => setEditing(null)}
                onSave={(b) => {
                  setBars([...bars, b]);
                  setEditing(null);
                }}
              />
            ) : (
              <button class="card add" onClick={() => setEditing('new')}>
                Add a new bar.
              </button>
            )}
          </>
        )}
      </main>

      {undo && (
        <div class="toast" role="status">
          Deleted “{undo.bar.name}”.
          <button class="btn" onClick={undoDelete}>
            Undo
          </button>
          <span class="hint">Archive instead keeps its stats.</span>
        </div>
      )}

      <footer class="footer">
        <button class="link" onClick={() => void forceSync()}>
          {crossDevice ? 'Sync now' : 'Force Sync'}
        </button>
        <span class="sync" role="status" aria-live="polite">
          {syncMsg || (syncStatus && syncStatus.phase !== 'off' ? syncStatus.text : adapter.status())}
        </span>
      </footer>
    </div>
  );
}
