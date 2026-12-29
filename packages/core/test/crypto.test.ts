import { describe, expect, it } from 'vitest';
import {
  formatRecoveryKey,
  fromBase64,
  generateDataKey,
  makeKeyCheck,
  open,
  parseRecoveryKey,
  randomBytes,
  recordId,
  seal,
  toBase64,
  unwrapWithPassphrase,
  unwrapWithRecoveryKey,
  verifyKeyCheck,
  wrapWithPassphrase,
  wrapWithRecoveryKey,
  WrongKeyError,
  DecryptError,
} from '../src';

const FAST = 1000; // PBKDF2 iterations for tests only; production uses 600 000.

describe('crypto', () => {
  it('base64 round trip', () => {
    const b = randomBytes(1000);
    expect(fromBase64(toBase64(b))).toEqual(b);
  });

  it('recovery key formats as 13 groups of 4 and parses back, tolerating typos of I/L/O and case', () => {
    const b = randomBytes(32);
    const text = formatRecoveryKey(b);
    expect(text).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){12}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(parseRecoveryKey(text)).toEqual(b);
    expect(parseRecoveryKey(text.toLowerCase().replace(/-/g, ' '))).toEqual(b);
    expect(() => parseRecoveryKey('too short')).toThrow(WrongKeyError);
  });

  it('records round-trip and are bound to their uid|rid', async () => {
    const keys = await generateDataKey();
    const s = await seal(keys, 'u1|r1', { name: 'Essay', current: 42 });
    expect(s.ct).not.toContain('Essay');
    expect(await open(keys, 'u1|r1', s)).toEqual({ name: 'Essay', current: 42 });
    await expect(open(keys, 'u2|r1', s)).rejects.toBeInstanceOf(DecryptError);
    const tampered = { ...s, ct: toBase64(fromBase64(s.ct).map((x, i) => (i === 0 ? x ^ 1 : x))) };
    await expect(open(keys, 'u1|r1', tampered)).rejects.toBeInstanceOf(DecryptError);
  });

  it('fresh IV per write', async () => {
    const keys = await generateDataKey();
    const a = await seal(keys, 'x', 1);
    const b = await seal(keys, 'x', 1);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ct).not.toBe(b.ct);
  });

  it('passphrase wrap/unwrap; wrong passphrase is a clear error', async () => {
    const keys = await generateDataKey();
    const w = await wrapWithPassphrase(keys, 'correct horse battery', FAST);
    expect(w).toMatchObject({ kdf: 'PBKDF2-SHA256', iterations: FAST });
    const back = await unwrapWithPassphrase(w, 'correct horse battery');
    expect(back.raw).toEqual(keys.raw);
    await expect(unwrapWithPassphrase(w, 'wrong horse battery')).rejects.toThrow('Wrong passphrase.');
  });

  it('recovery key unlocks the same data key and can re-wrap a new passphrase', async () => {
    const keys = await generateDataKey();
    const rk = randomBytes(32);
    const w = await wrapWithRecoveryKey(keys, rk);
    const back = await unwrapWithRecoveryKey(w, formatRecoveryKey(rk));
    const s = await seal(keys, 'a', 'secret');
    expect(await open(back, 'a', s)).toBe('secret');
    await expect(unwrapWithRecoveryKey(w, formatRecoveryKey(randomBytes(32)))).rejects.toThrow('Wrong recovery key.');
    const rewrapped = await wrapWithPassphrase(back, 'new passphrase!', FAST);
    expect((await unwrapWithPassphrase(rewrapped, 'new passphrase!')).raw).toEqual(keys.raw);
  });

  it('key check detects the wrong data key', async () => {
    const keys = await generateDataKey();
    const check = await makeKeyCheck(keys);
    expect(await verifyKeyCheck(keys, check)).toBe(true);
    expect(await verifyKeyCheck(await generateDataKey(), check)).toBe(false);
  });

  it('record IDs are stable per key, differ between accounts, and hide the name', async () => {
    const k1 = await generateDataKey();
    const k2 = await generateDataKey();
    const a = await recordId(k1, 'bar:abc123');
    expect(await recordId(k1, 'bar:abc123')).toBe(a);
    expect(await recordId(k2, 'bar:abc123')).not.toBe(a);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toContain('abc123');
  });
});
