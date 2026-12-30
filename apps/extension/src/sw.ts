import {
  advancePomodoro,
  badgeText,
  elapsedBadgeText,
  isArchived,
  isSimpleTimer,
  barStats,
  currentSegment,
  isComplete,
  lastUsedPomodoro,
  normalizeOrder,
  phaseEndsAt,
  phaseRemaining,
  projectedEnd,
  shouldRing,
  skipPhase,
  soundFile,
  togglePomodoro,
  valueAt,
  type Bar,
  type Doc,
  type Transition,
} from '@progress-tracker/core';
import { ChromeStorageAdapter } from './chromeStorage';
import { getDeviceId } from './deviceId';
import type { SyncRequest } from './sync/protocol';
import { SyncSession } from './sync/session';

/**
 * Background service worker. It never ticks: every value is computed from stored timestamps.
 * - one `end:<key>` alarm per running timer / future due date → notification
 * - one `pomo:<key>` alarm per running Pomodoro phase → advance, notify, sound
 * - a 1-minute `badge` alarm only while something runs → badge text
 * - applies the "Toolbar click opens" setting; handles keyboard commands
 */
const adapter = new ChromeStorageAdapter({ debounceMs: 0 });
const END = 'end:';
const POMO = 'pomo:';
const BADGE = 'badge';
const MIN = 60_000;
const icon = () => chrome.runtime.getURL('icons/icon-128.png');
const hm = (ms: number) => {
  const m = Math.floor(ms / MIN);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};

function applyToolbar(doc: Doc) {
  const panel = doc.settings.toolbarClick === 'sidePanel';
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: panel }).catch(() => undefined);
  void chrome.action.setPopup({ popup: panel ? '' : 'popup.html' });
}

/* -------------------------------------------------------------- badge */

function pomodoroBadge(bar: Bar, now: number): { text: string; color: string } | null {
  const st = bar.pomodoro?.state;
  if (!st) return null;
  const seg = currentSegment(st);
  if (st.status === 'waiting') return { text: '▶', color: '#555555' };
  if (st.status === 'paused') return { text: '❚❚', color: '#555555' };
  if (st.status !== 'running' || !seg) return null;
  const min = Math.ceil(phaseRemaining(st, now) / MIN);
  return { text: String(min), color: seg.kind === 'focus' ? '#d6453d' : '#2f8f5b' };
}

async function updateBadge(doc: Doc, now = Date.now()) {
  // The most recently used Pomodoro bar wins while it's active; otherwise the first running timer.
  const pomo = lastUsedPomodoro(doc);
  const pb = pomo ? pomodoroBadge(pomo, now) : null;
  const timer = normalizeOrder(doc.bars).find((b) => b.type === 'timer' && b.running && !isArchived(b));
  let text = '';
  let color = '#111111';
  if (pb) {
    ({ text, color } = pb);
  } else if (timer) {
    // A Simple timer shows elapsed time; a Goal timer shows the time left.
    text = isSimpleTimer(timer) ? elapsedBadgeText(valueAt(timer, now)) : badgeText(timer.end - valueAt(timer, now));
    color = isComplete(timer, now) ? '#2e7d32' : '#111111';
  }
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });
  const ticking = (pb && pomo?.pomodoro?.state.status === 'running') || !!timer;
  if (ticking) {
    if (!(await chrome.alarms.get(BADGE))) await chrome.alarms.create(BADGE, { periodInMinutes: 1 });
  } else {
    await chrome.alarms.clear(BADGE);
  }
}

/* ------------------------------------------------------------- alarms */

async function rebuildAlarms(doc: Doc, now = Date.now()) {
  const wanted = new Map<string, number>();
  for (const bar of doc.bars) {
    // Archived bars (including always-"running" due dates) get no alarms at all.
    if (isArchived(bar)) continue;
    if (bar.type === 'pomodoro') {
      const when = bar.pomodoro ? phaseEndsAt(bar.pomodoro.state) : null;
      if (when !== null) wanted.set(POMO + bar.key, Math.max(when, now + 500));
    } else if (doc.settings.notifications) {
      const when = projectedEnd(bar, now);
      if (when !== null) wanted.set(END + bar.key, when);
    }
  }
  const all = await chrome.alarms.getAll();
  for (const a of all) {
    if ((a.name.startsWith(END) || a.name.startsWith(POMO)) && !wanted.has(a.name)) await chrome.alarms.clear(a.name);
  }
  for (const [name, when] of wanted) {
    const a = all.find((x) => x.name === name);
    if (!a || Math.abs(a.scheduledTime - when) > 1000) await chrome.alarms.create(name, { when });
  }
}

async function refresh() {
  const doc = await adapter.load();
  applyToolbar(doc);
  await rebuildAlarms(doc);
  await updateBadge(doc);
}

let pending: ReturnType<typeof setTimeout> | undefined;
function scheduleRefresh() {
  clearTimeout(pending);
  pending = setTimeout(() => void refresh(), 300);
}

/* -------------------------------------------------------------- audio */

let creating: Promise<void> | null = null;
let lastPlay = 0;

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen
    .createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Play the sound the user picked when a Pomodoro phase ends.',
    })
    .finally(() => (creating = null));
  await creating;
}

async function playSound(file: string, volume: number) {
  lastPlay = Date.now();
  await ensureOffscreen();
  await chrome.runtime.sendMessage({ target: 'offscreen', type: 'play', url: chrome.runtime.getURL(file), volume });
}

chrome.runtime.onMessage.addListener((msg: { target?: string; type?: string }) => {
  if (msg?.target !== 'sw' || msg.type !== 'idle') return;
  // Close the offscreen document once nothing has been queued for a moment.
  setTimeout(() => {
    if (Date.now() - lastPlay >= 900) void chrome.offscreen.closeDocument().catch(() => undefined);
  }, 1000);
});

/* ------------------------------------------------------ notifications */

function describe(doc: Doc, bar: Bar, transitions: Transition[], now: number): string | null {
  const st = bar.pomodoro!.state;
  const end = [...transitions].reverse().find((t) => t.type === 'phase-end');
  const done = transitions.find((t) => t.type === 'plan-complete');
  const goal = transitions.find((t) => t.type === 'goal-met');
  const stats = barStats(doc, bar.key, now);
  if (done) {
    return `Session complete — ${hm(done.focusMs)} focus. Today ${hm(stats.todayMs)} / ${hm(stats.goalMs)}${
      stats.todayMs >= stats.goalMs ? ' · goal met 🎉' : ''
    }`;
  }
  if (end?.type === 'phase-end' && end.next) {
    const n = end.next;
    const focusNo = st.plan.slice(0, end.nextIndex + 1).filter((s) => s.kind === 'focus').length;
    const focusTotal = st.plan.filter((s) => s.kind === 'focus').length;
    const what = n.kind === 'focus' ? `Focus ${focusNo} of ${focusTotal}` : `${Math.round(n.ms / MIN)} min ${n.kind === 'long' ? 'long break' : 'break'}`;
    const head = end.ended === 'focus' ? 'Focus done' : 'Break over';
    const tail = end.autoStarted ? what : `press Start for ${what.charAt(0).toLowerCase()}${what.slice(1)}`;
    return `${head} — ${tail}${goal ? ' · daily goal reached 🎉' : ''}`;
  }
  return goal ? 'Daily focus goal reached 🎉' : null;
}

async function handlePomodoro(key: string) {
  const doc = await adapter.load();
  const now = Date.now();
  const dev = await getDeviceId();
  const { doc: next, transitions } = advancePomodoro(doc, key, now, dev);
  if (!transitions.length) return;
  await adapter.save(next);
  const bar = next.bars.find((b) => b.key === key);
  if (!bar?.pomodoro || isArchived(bar)) return;
  // Every copy advances (state and badge stay right), but only the device in use rings and notifies.
  if (!shouldRing(bar, dev, now)) return;
  const message = describe(next, bar, transitions, now);
  if (message && next.settings.notifications) {
    await chrome.notifications.create(`${POMO}${key}:${now}`, { type: 'basic', iconUrl: icon(), title: bar.name, message, priority: 2 });
  }
  // One sound for the most recent phase change (catch-up after sleep doesn't play a burst).
  const last = [...transitions].reverse().find((t) => t.type === 'phase-end');
  if (last?.type === 'phase-end') {
    const cfg = bar.pomodoro.config;
    const file = soundFile(last.ended === 'focus' ? cfg.focusEndSound : cfg.breakEndSound);
    if (file) await playSound(file, cfg.volume).catch(() => undefined);
  }
}

/* ------------------------------------------------------------ events */

/* ----------------------------------------------------- cross-device sync */

const sync = new SyncSession(adapter);

chrome.runtime.onMessage.addListener((msg: SyncRequest | { target?: string }, _sender, sendResponse) => {
  if ((msg as { target?: string })?.target !== 'sync') return;
  void sync.handle(msg as SyncRequest).then(sendResponse);
  return true; // async response
});

// The sign-in landing page hands over the email link (only that origin may connect: externally_connectable).
chrome.runtime.onMessageExternal.addListener((msg: { type?: string; link?: string }, sender, sendResponse) => {
  if (!SyncSession.isTrustedSender(sender) || msg?.type !== 'signin-link' || typeof msg.link !== 'string') return;
  void sync.finishSignIn(msg.link).then(
    () => sendResponse({ ok: true }),
    (e: unknown) => sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) }),
  );
  return true;
});

// Open views keep a port: sync every minute while one is open, every 15 minutes otherwise.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'view') return;
  sync.viewOpened();
  port.onDisconnect.addListener(() => sync.viewClosed());
});

chrome.runtime.onInstalled.addListener(() => {
  void refresh();
  void sync.onStartup();
});
chrome.runtime.onStartup.addListener(() => {
  void refresh();
  void sync.onStartup();
});
chrome.storage.onChanged.addListener((changes, area) => {
  scheduleRefresh();
  sync.onLocalChange(Object.keys(changes), area);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  void (async () => {
    if (alarm.name === 'sync') return sync.syncNow();
    if (alarm.name.startsWith(POMO)) {
      await handlePomodoro(alarm.name.slice(POMO.length));
      return refresh();
    }
    const doc = await adapter.load();
    if (alarm.name.startsWith(END)) {
      const key = alarm.name.slice(END.length);
      const bar = doc.bars.find((b) => b.key === key);
      // Alarms can fire late; allow a small margin before declaring completion.
      if (bar && !isArchived(bar) && doc.settings.notifications && isComplete(bar, Date.now() + 1500)) {
        await chrome.notifications.create(alarm.name, {
          type: 'basic',
          iconUrl: icon(),
          title: bar.name,
          message: bar.type === 'clock' ? 'Due date reached.' : `${bar.name} reached its goal.`,
          priority: 1,
        });
      }
    }
    await updateBadge(doc);
  })();
});

chrome.commands.onCommand.addListener((command) => {
  void (async () => {
    const doc = await adapter.load();
    const bar = lastUsedPomodoro(doc);
    if (!bar) return;
    const now = Date.now();
    const dev = await getDeviceId();
    const result =
      command === 'toggle-pomodoro'
        ? togglePomodoro(doc, bar.key, now, dev)
        : command === 'skip-phase'
          ? skipPhase(doc, bar.key, now, dev)
          : null;
    if (!result) return;
    await adapter.save(result.doc);
    await refresh();
  })();
});

chrome.notifications.onClicked.addListener((id) => {
  void chrome.notifications.clear(id);
  void chrome.tabs.create({ url: chrome.runtime.getURL('app.html?view=tab') });
});

// Service workers can be restarted at any time; make sure state is current.
void refresh();
