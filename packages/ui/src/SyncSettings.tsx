import { useEffect, useState } from 'preact/hooks';
import type { SyncClient, SyncStatus } from './platform';

/** Rough strength hint only (length and variety); the real protection is PBKDF2 + length. */
function strength(p: string): { label: string; ok: boolean } {
  if (p.length < 10) return { label: `${10 - p.length} more character(s) needed`, ok: false };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  if (p.length >= 16 || (p.length >= 12 && kinds >= 3)) return { label: 'Strong', ok: true };
  return { label: 'OK — longer is better (try a short sentence)', ok: true };
}

function useAsync() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await fn();
      if (done) setInfo(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, info, run, setError };
}

function PassphraseFields({ value, onInput, confirm, onConfirm }: { value: string; onInput: (v: string) => void; confirm: string; onConfirm: (v: string) => void }) {
  const s = strength(value);
  return (
    <>
      <label>
        Sync passphrase
        <input type="password" autoComplete="new-password" value={value} onInput={(e) => onInput(e.currentTarget.value)} minLength={10} />
      </label>
      <p class={s.ok ? 'hint' : 'error'}>{value ? s.label : 'At least 10 characters. Every device needs it to read your synced data.'}</p>
      <label>
        Repeat passphrase
        <input type="password" autoComplete="new-password" value={confirm} onInput={(e) => onConfirm(e.currentTarget.value)} />
      </label>
    </>
  );
}

function RecoveryKey({ client, onDone }: { client: SyncClient; onDone: () => void }) {
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const a = useAsync();
  useEffect(() => {
    void client.pendingRecoveryKey().then(setKey);
  }, [client]);
  if (key === undefined) return <p class="hint">Loading…</p>;
  if (key === null) {
    return <p class="error">This setup expired (the browser was restarted). Choose your passphrase again below.</p>;
  }
  const download = () => {
    const blob = new Blob(
      [`Progress Tracker — sync recovery key\n\n${key}\n\nKeep this safe. It unlocks your synced data if you forget your sync passphrase.\n`],
      { type: 'text/plain' },
    );
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'progress-tracker-recovery-key.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <div class="sync-box">
      <h4>Your recovery key</h4>
      <p class="hint">
        If you forget your passphrase, this key is the only other way to read your synced data. Nobody — not even the
        developer — can recover it for you. Save it somewhere safe (a password manager or a printed copy).
      </p>
      <code class="recovery">{key}</code>
      <div class="form-actions start">
        <button class="btn" onClick={() => void navigator.clipboard.writeText(key)}>
          Copy
        </button>
        <button class="btn" onClick={download}>
          Download .txt
        </button>
      </div>
      <label class="check">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.currentTarget.checked)} />I saved my recovery key
      </label>
      {a.error && <p class="error" role="alert">{a.error}</p>}
      <button class="btn primary" disabled={!saved || a.busy} onClick={() => void a.run(async () => { await client.confirmRecoverySaved(); onDone(); })}>
        {a.busy ? 'Uploading…' : 'Start syncing'}
      </button>
    </div>
  );
}

export function SyncSettings({ client }: { client: SyncClient }) {
  const [st, setSt] = useState<SyncStatus | null>(null);
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [linkEmail, setLinkEmail] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [recovery, setRecovery] = useState('');
  const [mode, setMode] = useState<'passphrase' | 'recovery' | 'reset'>('passphrase');
  const [changing, setChanging] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const a = useAsync();

  useEffect(() => {
    void client.getStatus().then(setSt);
    return client.subscribe(setSt);
  }, [client]);
  useEffect(() => {
    setPass('');
    setPass2('');
    setRecovery('');
    setMode('passphrase');
  }, [st?.phase]);

  if (!st) return null;
  const passOk = strength(pass).ok && pass === pass2;
  const mismatch = pass2 && pass !== pass2 ? <p class="error">The passphrases don’t match.</p> : null;
  const errors = (
    <>
      {a.error && <p class="error" role="alert">{a.error}</p>}
      {a.info && <p class="ok" role="status">{a.info}</p>}
    </>
  );

  const pasteForm = (
    <div class="sync-box">
      <label>
        Sign-in link from the email
        <input value={link} onInput={(e) => setLink(e.currentTarget.value)} placeholder="https://…" />
      </label>
      {st.phase !== 'awaiting-link' && (
        <label>
          Email address it was sent to
          <input type="email" value={linkEmail} onInput={(e) => setLinkEmail(e.currentTarget.value)} />
        </label>
      )}
      <button class="btn primary" disabled={!link || a.busy} onClick={() => void a.run(() => client.pasteLink(link, linkEmail || undefined))}>
        Sign in with link
      </button>
    </div>
  );

  return (
    <section class="sync" aria-labelledby="sync-h">
      <h3 id="sync-h">Sync across devices</h3>

      {st.phase === 'off' && (
        <>
          <p class="hint">
            Keep the same bars and focus history in Chrome, Edge and on other computers. Everything is encrypted on this
            device with a passphrase only you know; the sync service (Google Firebase, EU) stores only your email address,
            encrypted data and timestamps. Without this, bars sync only within the same browser.
          </p>
          <label>
            Email
            <input type="email" autoComplete="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} placeholder="you@example.com" />
          </label>
          {errors}
          <div class="form-actions start">
            <button
              class="btn primary"
              disabled={!email || a.busy}
              // turnOn asks for the permission first: it must run directly in this click.
              onClick={() => void a.run(() => client.turnOn(email))}
            >
              Turn on sync
            </button>
            <button class="btn" onClick={() => setShowPaste((v) => !v)} aria-expanded={showPaste}>
              I have a sign-in link
            </button>
          </div>
          {showPaste && pasteForm}
        </>
      )}

      {st.phase === 'awaiting-link' && (
        <>
          <p>
            We sent a sign-in link to <strong>{st.email}</strong>. Open it in <em>this</em> browser and you’ll be signed in
            automatically. If you opened it somewhere else, copy the link and paste it here.
          </p>
          <p class="hint">
            Can’t find it? Check your <strong>spam or junk folder</strong> — sign-in emails sometimes land there. The email
            comes from Progress Tracker (noreply@progress-tracker-prod-apps.firebaseapp.com). Marking it “Not spam” helps
            next time.
          </p>
          {pasteForm}
          {errors}
          <div class="form-actions start">
            <button class="btn" disabled={a.busy} onClick={() => void a.run(() => client.turnOn(st.email ?? ''), 'Sent again.')}>
              Send again
            </button>
            <button class="btn" onClick={() => void a.run(() => client.cancel())}>
              Cancel
            </button>
          </div>
        </>
      )}

      {st.phase === 'needs-setup' && (
        <div class="sync-box">
          <p>
            Signed in as <strong>{st.email}</strong>. Choose a <strong>sync passphrase</strong>. It encrypts your data before
            it leaves this device, and you’ll enter it once on each other device.
          </p>
          <PassphraseFields value={pass} onInput={setPass} confirm={pass2} onConfirm={setPass2} />
          {mismatch}
          {errors}
          <button class="btn primary" disabled={!passOk || a.busy} onClick={() => void a.run(() => client.setPassphrase(pass))}>
            {a.busy ? 'Creating keys…' : 'Continue'}
          </button>
        </div>
      )}

      {st.phase === 'confirm-recovery' && (
        <>
          <RecoveryKey client={client} onDone={() => undefined} />
          <details>
            <summary class="hint">Start over with a different passphrase</summary>
            <div class="sync-box">
              <PassphraseFields value={pass} onInput={setPass} confirm={pass2} onConfirm={setPass2} />
              {mismatch}
              {errors}
              <button class="btn" disabled={!passOk || a.busy} onClick={() => void a.run(() => client.setPassphrase(pass))}>
                Use this passphrase
              </button>
            </div>
          </details>
        </>
      )}

      {st.phase === 'locked' && (
        <div class="sync-box">
          <p>
            Signed in as <strong>{st.email}</strong>.{' '}
            {mode === 'passphrase'
              ? 'Enter your sync passphrase to unlock synced data on this device.'
              : mode === 'recovery'
                ? 'Enter your recovery key. You’ll then choose a new passphrase.'
                : 'Lost both your passphrase and recovery key? Reset deletes the synced copy in the cloud and starts over from this device. Data on this device is kept; other devices will need the new passphrase.'}
          </p>
          {mode === 'passphrase' && (
            <label>
              Sync passphrase
              <input type="password" autoComplete="current-password" value={pass} onInput={(e) => setPass(e.currentTarget.value)} />
            </label>
          )}
          {mode === 'recovery' && (
            <label>
              Recovery key
              <input value={recovery} onInput={(e) => setRecovery(e.currentTarget.value)} placeholder="XXXX-XXXX-…" spellcheck={false} />
            </label>
          )}
          {mode === 'reset' && <PassphraseFields value={pass} onInput={setPass} confirm={pass2} onConfirm={setPass2} />}
          {errors}
          <div class="form-actions start">
            {mode === 'passphrase' && (
              <button class="btn primary" disabled={!pass || a.busy} onClick={() => void a.run(() => client.unlock(pass))}>
                {a.busy ? 'Unlocking…' : 'Unlock'}
              </button>
            )}
            {mode === 'recovery' && (
              <button class="btn primary" disabled={!recovery || a.busy} onClick={() => void a.run(() => client.unlockWithRecoveryKey(recovery))}>
                Unlock
              </button>
            )}
            {mode === 'reset' && (
              <button class="btn primary danger" disabled={!passOk || a.busy} onClick={() => void a.run(() => client.reset(pass))}>
                Delete cloud copy and start over
              </button>
            )}
            {mode !== 'passphrase' && (
              <button class="btn" onClick={() => setMode('passphrase')}>
                Use passphrase
              </button>
            )}
            {mode !== 'recovery' && (
              <button class="btn" onClick={() => setMode('recovery')}>
                Use recovery key
              </button>
            )}
            {mode !== 'reset' && (
              <button class="btn" onClick={() => setMode('reset')}>
                Forgot both…
              </button>
            )}
            <button class="btn" onClick={() => void a.run(() => client.signOut())}>
              Sign out
            </button>
          </div>
        </div>
      )}

      {st.phase === 'ready' && (
        <div class="sync-box">
          <p>
            Signed in as <strong>{st.email}</strong>. <span role="status">{st.text}</span>
          </p>
          {st.needsNewPassphrase && (
            <p class="error">You unlocked with your recovery key. Choose a new passphrase now so your other devices can use it.</p>
          )}
          {(changing || st.needsNewPassphrase) && (
            <>
              <PassphraseFields value={pass} onInput={setPass} confirm={pass2} onConfirm={setPass2} />
              {mismatch}
              <button
                class="btn primary"
                disabled={!passOk || a.busy}
                onClick={() =>
                  void a.run(async () => {
                    await client.changePassphrase(pass);
                    setChanging(false);
                  }, 'Passphrase changed. Use the new one on other devices next time they ask.')
                }
              >
                Save new passphrase
              </button>
            </>
          )}
          <label class="check">
            <input type="checkbox" checked={st.stayUnlocked} onChange={(e) => void a.run(() => client.setStayUnlocked(e.currentTarget.checked))} />
            Stay unlocked on this device (otherwise the passphrase is asked after each browser restart)
          </label>
          {errors}
          <div class="form-actions start">
            <button class="btn primary" disabled={a.busy} onClick={() => void a.run(() => client.syncNow(), 'Synced.')}>
              Sync now
            </button>
            {!changing && !st.needsNewPassphrase && (
              <button class="btn" onClick={() => setChanging(true)}>
                Change passphrase
              </button>
            )}
            <button class="btn" onClick={() => void a.run(() => client.signOut())}>
              Sign out
            </button>
          </div>
          <details>
            <summary class="hint">Delete my synced data</summary>
            <p class="hint">
              Deletes every synced record, your keys and your sign-in account from the sync service. Bars on your devices
              stay where they are.
            </p>
            {confirmDelete ? (
              <div class="form-actions start">
                <button class="btn danger" disabled={a.busy} onClick={() => void a.run(() => client.deleteAccount(), 'Cloud data and account deleted.')}>
                  Yes, delete everything in the cloud
                </button>
                <button class="btn" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </button>
              </div>
            ) : (
              <button class="btn" onClick={() => setConfirmDelete(true)}>
                Delete cloud data and account…
              </button>
            )}
          </details>
        </div>
      )}
    </section>
  );
}
