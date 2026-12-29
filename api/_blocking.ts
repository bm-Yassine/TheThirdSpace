import type { Firestore } from 'firebase-admin/firestore';

import { hasEventEnded } from '../lib/eventTime';
import { normalizeStatus } from '../lib/participation';
import { Refusal, decide } from './_participation';

/**
 * Keeping someone away from what you host.
 *
 * They are never told, so nothing here answers with the word "blocked": they
 * lose a place the way anyone does when a host says no, and from then on the
 * host's activities are simply not in what the app shows them.
 */
export const block = async (db: Firestore, uid: string, other: string): Promise<void> => {
  if (uid === other) throw new Refusal('You can’t block yourself.');
  await db.collection('users').doc(uid).collection('blocked').doc(other).set({ uid: other, blockedAt: new Date() });

  const hosted = await db.collection('events').where('createdBy', '==', uid).get();
  for (const doc of hosted.docs) {
    if (hasEventEnded(doc.data() as any)) continue;
    const row = await doc.ref.collection('participants').doc(other).get();
    if (!row.exists || normalizeStatus((row.data() as any).status) === 'declined') continue;
    await decide(db, doc.id, uid, other, 'decline');
  }
};

/** Everyone who has blocked this person. */
export const blockedBy = async (db: Firestore, uid: string): Promise<string[]> =>
  (await db.collectionGroup('blocked').where('uid', '==', uid).get()).docs.map((doc) => doc.ref.parent.parent!.id);
