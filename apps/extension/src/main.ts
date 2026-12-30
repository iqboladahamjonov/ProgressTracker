import '@progress-tracker/ui/styles.css';
import { mount, type Platform } from '@progress-tracker/ui';
import { ChromeStorageAdapter } from './chromeStorage';
import { getDeviceId } from './deviceId';
import { createSyncClient } from './sync/client';

const isPopup = location.pathname.endsWith('popup.html');
const view: Platform['view'] = isPopup
  ? 'popup'
  : new URLSearchParams(location.search).get('view') === 'tab'
    ? 'tab'
    : 'panel';

// sidePanel.open() must run synchronously inside the click, so look up the window id early.
let windowId: number | undefined;
void chrome.windows.getCurrent().then((w) => (windowId = w.id));

const platform: Platform = {
  view,
  supportsToolbarSetting: true,
  sync: createSyncClient(),
  assetUrl: (path) => chrome.runtime.getURL(path),
  getShortcuts: async () =>
    (await chrome.commands.getAll())
      .filter((c) => c.name && c.name !== '_execute_action')
      .map((c) => ({ name: c.name!, description: c.description ?? c.name!, shortcut: c.shortcut ?? '' })),
  openShortcuts: () => void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }),
  openTab:
    view === 'tab'
      ? undefined
      : () => {
          void chrome.tabs.create({ url: chrome.runtime.getURL('app.html?view=tab') });
          if (isPopup) window.close();
        },
  openSidePanel:
    view === 'popup'
      ? () => {
          if (windowId === undefined) return;
          void chrome.sidePanel.open({ windowId }).then(() => window.close());
        }
      : undefined,
};

const root = document.getElementById('root');
if (root) void getDeviceId().then((deviceId) => mount(root, new ChromeStorageAdapter(), { ...platform, deviceId }));
