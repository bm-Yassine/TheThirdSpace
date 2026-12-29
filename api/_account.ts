import type { Firestore } from 'firebase-admin/firestore';

import { hasEventEnded } from '../lib/eventTime';
import { leave, setCancelled } from './_participation';

/**
 * Erases everything about one person.
 *
 * The law calls it the right to erasure, and it means their data, not just
 * their login. It runs here rather than in the browser because much of it is
 * in places the person may not write to — ratings about them, their name in
 * somebody else's inbox — and because it has to finish even if they close the
 * tab halfway.
 *
 * Payment records are kept, without a name: accounting law outlasts the
 * account.
 */
export const eraseAccount = async (db: Firestore, uid: string): Promise<void> => {
  const user = db.collection('users').doc(uid);

  // What they were putting on: tell people before it disappears.
  const hosted = await db.collection('events').where('createdBy', '==', uid).get();
  for (const doc of hosted.docs) {
    const event = doc.data() as any;
    if (event.status === 'active' && !hasEventEnded(event)) {
      await setCancelled(db, doc.id, uid, true, 'The host closed their account');
    }
    const [people, place] = await Promise.all([
      doc.ref.collection('participants').get(), doc.ref.collection('place').get(),
    ]);
    await Promise.all([...people.docs, ...place.docs].map((row) => row.ref.delete()));
    await doc.ref.delete();
  }

  // Where they had a place: free it, so the next person moves up.
  const places = await user.collection('commitments').get();
  for (const place of places.docs) await leave(db, place.id, uid);

  const [given, received, theirReports] = await Promise.all([
    db.collection('ratings').where('raterUid', '==', uid).get(),
    db.collection('ratings').where('rateeUid', '==', uid).get(),
    db.collection('reports').where('reporterUid', '==', uid).get(),
  ]);
  await Promise.all([...given.docs, ...received.docs].map((doc) => doc.ref.delete()));
  // The report still matters; who made it no longer does.
  await Promise.all(theirReports.docs.map((doc) => doc.ref.update({ reporterUid: 'deleted' })));

  // Threads stay, since they are the other person's too, without anything that
  // says who this was.
  const threads = await db
    .collection('conversations')
    .where('participantIds', 'array-contains', uid)
    .get();
  for (const thread of threads.docs) {
    const own = await thread.ref.collection('messages').where('senderId', '==', uid).get();
    await Promise.all(own.docs.map((message) => message.ref.delete()));
    const data = thread.data() as any;
    await thread.ref.update({
      participantProfiles: {
        ...data.participantProfiles,
        [uid]: { displayName: 'Deleted account', photoURL: null },
      },
      ...(data.lastMessageSenderId === uid ? { lastMessage: '' } : {}),
    });
  }

  for (const name of [
    'favorites', 'commitments', 'createdEvents', 'ratedEvents', 'blocked', 'joinedEvents',
    'notifications', 'signals', 'pushTokens', 'private',
  ]) {
    const all = await user.collection(name).get();
    await Promise.all(all.docs.map((doc) => doc.ref.delete()));
  }
  await db.collection('suspensions').doc(uid).delete();
  await user.delete();
};
