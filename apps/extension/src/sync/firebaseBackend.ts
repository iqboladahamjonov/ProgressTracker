import type { AccountKeys, PullPage, RemoteRecord, SyncBackend } from '@progress-tracker/core';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  deleteUser,
  getAuth,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signOut,
  type Auth,
} from 'firebase/auth/web-extension';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore/lite';
import { FIREBASE_CONFIG, SIGNIN_LANDING_URL } from './config';

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

function services() {
  app ??= getApps()[0] ?? initializeApp(FIREBASE_CONFIG);
  auth ??= getAuth(app);
  db ??= getFirestore(app);
  return { auth, db };
}

/* --------------------------------------------------------------- auth */

export async function currentUser() {
  const { auth } = services();
  await auth.authStateReady();
  return auth.currentUser;
}

export async function sendLink(email: string, extensionId: string) {
  const { auth } = services();
  await sendSignInLinkToEmail(auth, email, {
    url: `${SIGNIN_LANDING_URL}?ext=${encodeURIComponent(extensionId)}`,
    handleCodeInApp: true,
  });
}

export function isValidLink(link: string): boolean {
  try {
    const u = new URL(link);
    if (u.protocol !== 'https:') return false;
    return isSignInWithEmailLink(services().auth, link);
  } catch {
    return false;
  }
}

export async function completeLink(email: string, link: string) {
  const { auth } = services();
  const cred = await signInWithEmailLink(auth, email, link);
  return cred.user;
}

export async function signOutUser() {
  await signOut(services().auth);
}

/** Deletes the Firebase Auth user. May throw auth/requires-recent-login. */
export async function deleteAuthUser() {
  const user = await currentUser();
  if (user) await deleteUser(user);
}

/* -------------------------------------------------------------- data */

/**
 * Pull cursor: "<seconds>.<nanoseconds>|<docId>". Records are read in (serverAt, documentId) order,
 * so a batch (all writes share one commit timestamp) is paged without gaps. Firestore reads are
 * strongly consistent: anything committed after a read has a later timestamp than everything it saw.
 */
const encodeCursor = (t: Timestamp, id: string) => `${t.seconds}.${t.nanoseconds}|${id}`;
function decodeCursor(c: string): [Timestamp, string] | null {
  const m = /^(\d+)\.(\d+)\|(.+)$/.exec(c);
  return m ? [new Timestamp(Number(m[1]), Number(m[2])), m[3]!] : null;
}
const BATCH = 400;

export class FirebaseBackend implements SyncBackend {
  constructor(private readonly userId: string) {}

  uid() {
    return this.userId;
  }

  private userDoc() {
    return doc(services().db, 'users', this.userId);
  }
  private records() {
    return collection(services().db, 'users', this.userId, 'records');
  }

  async getAccount(): Promise<AccountKeys | null> {
    const snap = await getDoc(this.userDoc());
    return snap.exists() ? (snap.data() as AccountKeys) : null;
  }

  async putAccount(account: AccountKeys) {
    await setDoc(this.userDoc(), { ...account, schema: 1 });
  }

  async pull(cursor: string, max: number): Promise<PullPage> {
    const after = decodeCursor(cursor);
    const base = [orderBy('serverAt'), orderBy(documentId())] as const;
    const q = after
      ? query(this.records(), ...base, startAfter(after[0], after[1]), limit(max))
      : query(this.records(), ...base, limit(max));
    const snap = await getDocs(q);
    let next = cursor;
    const records: RemoteRecord[] = snap.docs.map((d) => {
      const x = d.data() as Omit<RemoteRecord, 'rid' | 'serverAt'> & { serverAt: Timestamp };
      next = encodeCursor(x.serverAt, d.id);
      return { rid: d.id, iv: x.iv, ct: x.ct, deleted: x.deleted, updatedAt: x.updatedAt, deviceId: x.deviceId, serverAt: x.serverAt.toMillis() };
    });
    return { records, cursor: next, hasMore: records.length === max };
  }

  async push(records: RemoteRecord[]) {
    for (let i = 0; i < records.length; i += BATCH) {
      const batch = writeBatch(services().db);
      for (const r of records.slice(i, i + BATCH)) {
        batch.set(doc(this.records(), r.rid), {
          iv: r.iv,
          ct: r.ct,
          deleted: r.deleted,
          updatedAt: r.updatedAt,
          deviceId: r.deviceId,
          serverAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  }

  async deleteAll() {
    for (;;) {
      const snap = await getDocs(query(this.records(), limit(BATCH)));
      if (snap.empty) break;
      const batch = writeBatch(services().db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(this.userDoc());
  }
}
