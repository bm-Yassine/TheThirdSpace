import type { Firestore } from 'firebase-admin/firestore';

import { trendsFrom, WORTH, type Person, type Choice } from '../lib/trends';
import { tune, type Shown } from '../lib/tuning';
import type { Event } from '../lib/types';

/**
 * Adds up what everyone has joined and saved in the last month, and publishes the
 * totals for every feed to use. What it may and may not say is in lib/trends.
 */
const MONTH = 30 * 86_400_000;
/** The newest of each. Enough to know what is popular, and a ceiling on the bill. */
const MOST = { events: 1000, saved: 5000, shown: 3000 };

const millis = (value: any): number => value?.toMillis?.() ?? (new Date(value).getTime() || 0);

export const trendsRef = (db: Firestore) => db.collection('trends').doc('now');

export const findTrends = async (db: Firestore, now: Date) => {
  const since = new Date(now.getTime() - MONTH);
  const latest = (group: string, field: string, most: number) =>
    db.collectionGroup(group).where(field, '>=', since).orderBy(field, 'desc').limit(most).get();
  const [listed, saved, seen] = await Promise.all([
    db.collection('events').where('startsAt', '>=', since.toISOString()).limit(MOST.events).get(),
    latest('favorites', 'addedAt', MOST.saved),
    latest('signals', 'recordedAt', MOST.shown),
  ]);

  const events = new Map<string, Event>();
  for (const doc of listed.docs) {
    const event = { ...(doc.data() as any), id: doc.id } as Event;
    if (event.status === 'active') events.set(doc.id, event);
  }

  const picks: Choice[] = saved.docs.map((doc) => ({
    uid: doc.ref.parent.parent!.id, eventId: doc.id, at: millis(doc.data().addedAt), worth: WORTH.saved,
  }));
  const taken = [...events.values()].filter((event) =>
    [event.attendees, event.pendingCount, event.waitlistCount].some((count) => Number(count) > 0)
  );
  await Promise.all(
    taken.map(async (event) => {
      // Asking and waiting are wanting to go, too.
      const people = await db.collection('events').doc(String(event.id)).collection('participants').get();
      for (const doc of people.docs) {
        const row = doc.data();
        if (row.status !== 'declined') {
          picks.push({ uid: doc.id, eventId: String(event.id), at: millis(row.joinedAt), worth: WORTH.joined });
        }
      }
    })
  );

  const uids = [...new Set(picks.map((pick) => pick.uid))];
  const profiles = uids.length ? await db.getAll(...uids.map((uid) => db.collection('users').doc(uid))) : [];
  const people = new Map<string, Person>(profiles.map((doc) => [doc.id, (doc.data() ?? {}) as Person]));

  const shown: Shown[] = seen.docs.flatMap((doc) =>
    ((doc.data().events ?? []) as any[])
      .filter((row) => row?.action === 'impression' && row.features)
      .map((row) => ({ uid: doc.ref.parent.parent!.id, eventId: String(row.eventId), at: Number(row.at), features: row.features }))
  );

  const trends = trendsFrom(picks, events, people, now);
  await trendsRef(db).set({ ...trends, weights: tune(shown, picks), at: now });
  return { picks: picks.length, people: uids.length, activities: Object.keys(trends.everyone.events).length };
};
