/**
 * End-to-end encryption for cross-device sync. WebCrypto only (browsers, Node ≥ 20, Capacitor, Tauri).
 *
 * - Data key (DK): 32 random bytes, never leaves a device unwrapped.
 *   Sub-keys are derived with HKDF: an AES-256-GCM record key and an HMAC-SHA256 record-ID key.
 * - The DK is stored on the server only wrapped:
 *     · by a passphrase key  (PBKDF2-SHA256, 600 000 iterations, random salt), and
 *     · by a recovery key    (256 random bits shown as Crockford base32, HKDF → AES-GCM).
 * - Records: AES-256-GCM, fresh 12-byte IV per write, AAD = "uid|rid".
 * - Record IDs: base64url(HMAC-SHA256(ridKey, "<kind>:<key>")), so the server never sees bar keys.
 */

/** Byte arrays backed by a plain ArrayBuffer (what WebCrypto accepts). */
export type Bytes = Uint8Array<ArrayBuffer>;

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const PBKDF2_ITERATIONS = 600_000;
const KEY_CHECK_TEXT = 'progress-tracker:key-check:v1';

export class WrongKeyError extends Error {
  override name = 'WrongKeyError';
}
export class DecryptError extends Error {
  override name = 'DecryptError';
}

/* ------------------------------------------------------------- encoding */

export function toBase64(bytes: Bytes): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(b64: string): Bytes {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const toBase64Url = (b: Bytes) => toBase64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function randomBytes(n: number): Bytes {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 32 bytes → 52 Crockford base32 characters in 13 groups of 4, e.g. "7K3Q-…". */
export function formatRecoveryKey(bytes: Bytes): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += CROCKFORD[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += CROCKFORD[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)!.join('-');
}

/** Parse a recovery key typed by a person (case, spaces, dashes and I/L/O confusions tolerated). */
export function parseRecoveryKey(text: string): Bytes {
  const clean = text.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  if (clean.length !== 52 || [...clean].some((c) => !CROCKFORD.includes(c))) {
    throw new WrongKeyError('That recovery key is not valid. It has 52 letters and digits in groups of 4.');
  }
  const out = new Uint8Array(32);
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const c of clean) {
    value = ((value << 5) | CROCKFORD.indexOf(c)) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      if (i < 32) out[i++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  return out;
}

/* ---------------------------------------------------------------- keys */

export interface SyncKeys {
  /** Raw data key, kept so it can be cached (storage.session) and re-wrapped. */
  raw: Bytes;
  recordKey: CryptoKey;
  ridKey: CryptoKey;
}

async function hkdf(raw: Bytes, info: string, usage: 'aes' | 'hmac', salt = new Uint8Array(32)): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  const params = { name: 'HKDF', hash: 'SHA-256', salt, info: enc.encode(info) };
  return usage === 'aes'
    ? subtle().deriveKey(params, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    : subtle().deriveKey(params, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
}

export async function importDataKey(raw: Bytes): Promise<SyncKeys> {
  if (raw.length !== 32) throw new WrongKeyError('Invalid data key.');
  return {
    raw: new Uint8Array(raw),
    recordKey: await hkdf(raw, 'progress-tracker:records:v1', 'aes'),
    ridKey: await hkdf(raw, 'progress-tracker:record-ids:v1', 'hmac'),
  };
}

export function generateDataKey(): Promise<SyncKeys> {
  return importDataKey(randomBytes(32));
}

/* ------------------------------------------------------------ wrapping */

export interface WrappedKey {
  kdf: 'PBKDF2-SHA256' | 'HKDF-SHA256';
  iterations?: number;
  salt: string;
  iv: string;
  wrapped: string;
}

const WRAP_AAD = enc.encode('progress-tracker:data-key:v1');

async function aesWrap(kek: CryptoKey, raw: Bytes) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: WRAP_AAD }, kek, raw));
  return { iv: toBase64(iv), wrapped: toBase64(ct) };
}
async function aesUnwrap(kek: CryptoKey, w: WrappedKey, wrongMessage: string): Promise<SyncKeys> {
  try {
    const raw = await subtle().decrypt({ name: 'AES-GCM', iv: fromBase64(w.iv), additionalData: WRAP_AAD }, kek, fromBase64(w.wrapped));
    return await importDataKey(new Uint8Array(raw));
  } catch (e) {
    if (e instanceof WrongKeyError) throw e;
    throw new WrongKeyError(wrongMessage);
  }
}

async function passphraseKek(passphrase: string, salt: Bytes, iterations: number) {
  const base = await subtle().importKey('raw', enc.encode(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function wrapWithPassphrase(keys: SyncKeys, passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<WrappedKey> {
  const salt = randomBytes(16);
  const kek = await passphraseKek(passphrase, salt, iterations);
  return { kdf: 'PBKDF2-SHA256', iterations, salt: toBase64(salt), ...(await aesWrap(kek, keys.raw)) };
}

export async function unwrapWithPassphrase(w: WrappedKey, passphrase: string): Promise<SyncKeys> {
  const kek = await passphraseKek(passphrase, fromBase64(w.salt), w.iterations ?? PBKDF2_ITERATIONS);
  return aesUnwrap(kek, w, 'Wrong passphrase.');
}

export async function wrapWithRecoveryKey(keys: SyncKeys, recovery: Bytes): Promise<WrappedKey> {
  const salt = randomBytes(16);
  const kek = await hkdf(recovery, 'progress-tracker:recovery:v1', 'aes', salt);
  return { kdf: 'HKDF-SHA256', salt: toBase64(salt), ...(await aesWrap(kek, keys.raw)) };
}

export async function unwrapWithRecoveryKey(w: WrappedKey, recoveryText: string): Promise<SyncKeys> {
  const kek = await hkdf(parseRecoveryKey(recoveryText), 'progress-tracker:recovery:v1', 'aes', fromBase64(w.salt));
  return aesUnwrap(kek, w, 'Wrong recovery key.');
}

/* ------------------------------------------------------------- records */

export interface Sealed {
  iv: string;
  ct: string;
}

export async function seal(keys: SyncKeys, aad: string, value: unknown): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, keys.recordKey, enc.encode(JSON.stringify(value)));
  return { iv: toBase64(iv), ct: toBase64(new Uint8Array(ct)) };
}

export async function open<T = unknown>(keys: SyncKeys, aad: string, sealed: Sealed): Promise<T> {
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData: enc.encode(aad) }, keys.recordKey, fromBase64(sealed.ct));
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    throw new DecryptError('A synced record could not be decrypted (wrong key or tampered data).');
  }
}

/** Opaque, stable record ID for a local record name such as "bar:<key>". */
export async function recordId(keys: SyncKeys, name: string): Promise<string> {
  const mac = await subtle().sign('HMAC', keys.ridKey, enc.encode(name));
  return toBase64Url(new Uint8Array(mac));
}

/** Encrypted known text, stored with the account, to detect a wrong key before touching data. */
export function makeKeyCheck(keys: SyncKeys): Promise<Sealed> {
  return seal(keys, 'key-check', KEY_CHECK_TEXT);
}

export async function verifyKeyCheck(keys: SyncKeys, check: Sealed): Promise<boolean> {
  try {
    return (await open<string>(keys, 'key-check', check)) === KEY_CHECK_TEXT;
  } catch {
    return false;
  }
}
