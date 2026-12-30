/**
 * This browser profile's device id: random, stored in chrome.storage.local (never synced).
 * Used to decide which device rings for a Pomodoro and to keep each device's focus history apart.
 */
const KEY = 'device:id';
let cached: Promise<string> | null = null;

export function getDeviceId(): Promise<string> {
  cached ??= (async () => {
    const got = (await chrome.storage.local.get(KEY))[KEY];
    if (typeof got === 'string' && /^[0-9a-f]{12}$/.test(got)) return got;
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    await chrome.storage.local.set({ [KEY]: id });
    // Another context may have created one at the same moment: everyone adopts the stored value.
    const stored = (await chrome.storage.local.get(KEY))[KEY];
    return typeof stored === 'string' ? stored : id;
  })();
  return cached;
}
