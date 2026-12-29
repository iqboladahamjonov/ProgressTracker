// Firestore security-rules tests. Run with: cd firebase && npm install && npm run test:rules
// (needs Java 21+ for the Firestore emulator).
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-progress-tracker',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const wrapped = (kdf) => ({ kdf, ...(kdf === 'PBKDF2-SHA256' ? { iterations: 600000 } : {}), salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iv: 'aXZpdml2aXZpdml2', wrapped: 'd'.repeat(64) });
const account = () => ({ passphrase: wrapped('PBKDF2-SHA256'), recovery: wrapped('HKDF-SHA256'), keyCheck: { iv: 'aXZpdml2aXZpdml2', ct: 'Y3Q=' }, createdAt: Date.now() });
const record = (extra = {}) => ({ iv: 'aXZpdml2aXZpdml2', ct: 'Y2lwaGVydGV4dA==', deleted: false, updatedAt: Date.now(), deviceId: 'abcdef0123456789', serverAt: serverTimestamp(), ...extra });

const as = (uid) => env.authenticatedContext(uid).firestore();

test('owner can create and read their account and records', async () => {
  const db = as('alice');
  await assertSucceeds(setDoc(doc(db, 'users/alice'), account()));
  await assertSucceeds(getDoc(doc(db, 'users/alice')));
  await assertSucceeds(setDoc(doc(db, 'users/alice/records/rid1'), record()));
  await assertSucceeds(getDocs(collection(db, 'users/alice/records')));
  await assertSucceeds(deleteDoc(doc(db, 'users/alice/records/rid1')));
});

test('other users and signed-out clients are denied', async () => {
  await assertSucceeds(setDoc(doc(as('alice'), 'users/alice'), account()));
  await assertFails(getDoc(doc(as('mallory'), 'users/alice')));
  await assertFails(getDocs(collection(as('mallory'), 'users/alice/records')));
  await assertFails(setDoc(doc(as('mallory'), 'users/alice/records/x'), record()));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/alice')));
});

test('invalid documents are denied', async () => {
  const db = as('alice');
  await assertFails(setDoc(doc(db, 'users/alice/records/r'), record({ name: 'plaintext leak' })));
  await assertFails(setDoc(doc(db, 'users/alice/records/r'), record({ ct: 'x'.repeat(65537) })));
  await assertFails(setDoc(doc(db, 'users/alice/records/r'), record({ serverAt: 123 })));
  await assertFails(setDoc(doc(db, 'users/alice/records/r'), record({ deleted: 'yes' })));
  await assertFails(setDoc(doc(db, 'users/alice'), { ...account(), passphrase: { ...wrapped('PBKDF2-SHA256'), iterations: 10 } }));
  await assertFails(setDoc(doc(db, 'other/thing'), { a: 1 }));
});
