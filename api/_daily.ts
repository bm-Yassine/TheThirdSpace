import type { Firestore } from 'firebase-admin/firestore';

import { isWeeklyDay, justEnded, parisDay, startingSoon, thisWeekend } from '../lib/daily';
import { getEventStart } from '../lib/eventTime';
import { safeImageUrl, whenAndWhere } from '../lib/eventPreview';
import { rankEvents } from '../lib/recommend';
import { expandInterests } from '../lib/taxonomy';
import type { Trends } from '../lib/trends';
import type { Event } from '../lib/types';
import { SITE, unsubscribeUrl, type Email } from './_email';
import { blockedBy } from './_blocking';
import { notify } from './_notify';
import { promote, withAddress } from './_participation';
import { trendsRef } from './_trends';

/** What goes out each morning. See ./daily for when, and who may set it off. */

type AddressOf = (uid: string) => Promise<string | null>;

const DAY = 86_400_000;
const PICKS = 3;

/** Active activities starting between two moments. */
const eventsBetween = async (db: Firestore, from: Date, to: Date): Promise<Event[]> => {
  const found = await db
    .collection('events')
    .where('startsAt', '>=', from.toISOString())
    .where('startsAt', '<', to.toISOString())
    .get();
  return found.docs
    .map((doc) => ({ ...(doc.data() as any), id: doc.id }))
    .filter((event) => event.status === 'active');
};

const goingTo = async (db: Firestore, eventId: string): Promise<string[]> =>
  (await db.collection('events').doc(eventId).collection('participants').where('status', '==', 'confirmed').get())
    .docs.map((doc) => doc.id);

/** "Today: Supper club", to the host and everyone with a place. */
export const remind = async (db: Firestore, now: Date, outbox: Email[]): Promise<number> => {
  const events = startingSoon(await eventsBetween(db, now, new Date(now.getTime() + 2 * DAY)), now);
  let told = 0;
  for (const event of events) {
    const eventId = String(event.id);
    const start = getEventStart(event)!;
    // Everyone told here has a place, so they get the address.
    const [going, exact] = await Promise.all([goingTo(db, eventId), withAddress(db, eventId, event)]);
    const people = new Set([...going, event.createdBy].filter(Boolean) as string[]);
    await Promise.all(
      [...people].map((uid) =>
        notify(db, uid, {
          kind: 'event_reminder',
          context: {
            eventTitle: event.title,
            reason: `${whenAndWhere(exact)}.`,
            tomorrow: parisDay(start) !== parisDay(now),
          },
          route: '/activity_detail',
          params: { eventId },
          // Moved to another day, it is worth saying again.
          once: `reminder-${eventId}-${parisDay(start)}`,
        }, outbox)
      )
    );
    told += people.size;
  }
  return told;
};

/**
 * Places that opened up and were not taken, offered to whoever is next in line.
 * Someone offered a place they have to pay for may never do it, and without
 * this nobody behind them would hear of it.
 */
export const passOn = async (db: Firestore, now: Date): Promise<number> => {
  const events = await eventsBetween(db, now, new Date(now.getTime() + 400 * DAY));
  let offered = 0;
  for (const event of events.filter(({ waitlistCount }) => Number(waitlistCount) > 0)) {
    offered += (await promote(db, String(event.id), Infinity)).length;
  }
  return offered;
};

/** "How was it?", the morning after, to anyone who has not said. */
export const askForRatings = async (db: Firestore, now: Date, outbox: Email[]): Promise<number> => {
  const events = justEnded(await eventsBetween(db, new Date(now.getTime() - 4 * DAY), now), now);
  let asked = 0;
  for (const event of events) {
    const eventId = String(event.id);
    const guests = await goingTo(db, eventId);
    // A host nobody came to has nobody to rate.
    if (!guests.length) continue;
    const people = new Set([...guests, event.createdBy].filter(Boolean) as string[]);
    await Promise.all(
      [...people].map(async (uid) => {
        const rated = await db.collection('users').doc(uid).collection('ratedEvents').doc(eventId).get();
        if (rated.exists) return;
        asked += 1;
        await notify(db, uid, {
          kind: 'rating_ready',
          context: { eventTitle: event.title },
          route: '/post_event_rating',
          params: { eventId },
          once: `rate-${eventId}`,
        }, outbox);
      })
    );
  }
  return asked;
};

/** Thursday's suggestions, to those who asked for them. Nothing good on, nothing sent. */
export const weeklyPicks = async (db: Firestore, now: Date, addressOf: AddressOf): Promise<Email[]> => {
  if (!isWeeklyDay(now)) return [];
  const events = thisWeekend(await eventsBetween(db, now, new Date(now.getTime() + 5 * DAY)), now).filter(
    (event) => !Number(event.maxAttendees) || Number(event.attendees || 0) < Number(event.maxAttendees)
  );
  if (!events.length) return [];

  const [wanting, popular] = await Promise.all([
    db.collectionGroup('private').where('email.weekly', '==', true).get(),
    trendsRef(db).get(),
  ]);
  const trends = (popular.data() as Trends | undefined) ?? null;
  const today = parisDay(now);
  const emails = await Promise.all(
    wanting.docs.map(async (settings): Promise<Email | null> => {
      const user = settings.ref.parent.parent!;
      if ((settings.data() as any).weeklySentOn === today) return null;

      const [profile, places, blocked, hidden, to] = await Promise.all([
        user.get(), user.collection('commitments').get(), user.collection('blocked').get(), blockedBy(db, user.id),
        addressOf(user.id),
      ]);
      if (!to) return null;
      const taken = new Set(places.docs.map((doc) => doc.id));
      const unwanted = new Set([user.id, ...blocked.docs.map((doc) => doc.id), ...hidden]);
      const person = (profile.data() as any) ?? {};
      const picks = rankEvents(
        events.filter((event) => !taken.has(String(event.id)) && !unwanted.has(String(event.createdBy))),
        { interests: expandInterests(person.interests ?? []), personality: person.personality ?? null, coords: null, now, trends }
      ).slice(0, PICKS);
      if (!picks.length) return null;

      // Before sending: missing a week is better than getting it twice.
      await settings.ref.set({ weeklySentOn: today }, { merge: true });
      return {
        to,
        content: {
          title: ['One', 'Two', 'Three'][picks.length - 1] + ' for your weekend',
          body: 'Picked from what’s on, going by what you told us you like.',
          cards: picks.map(({ event }) => ({
            title: event.title,
            line: whenAndWhere(event as any),
            url: `${SITE}/e/${encodeURIComponent(String(event.id))}`,
            imageUrl: safeImageUrl(event.imageUrl),
          })),
          button: { label: 'See everything on', url: `${SITE}/home` },
          why: 'You asked for these on Thursdays.',
          unsubscribeUrl: unsubscribeUrl(user.id, 'weekly'),
        },
      };
    })
  );
  return emails.filter((email): email is Email => !!email);
};

/** For whoever moderates: what is waiting, for as long as it is. */
export const moderatorNote = async (db: Firestore, moderators: string[]): Promise<Email[]> => {
  if (!moderators.length) return [];
  const [reports, refunds] = await Promise.all([
    db.collection('reports').where('status', '==', 'open').get(),
    db.collection('payments').where('status', '==', 'refund_due').get(),
  ]);
  const waiting = [
    reports.size && `${reports.size} ${reports.size === 1 ? 'report' : 'reports'}`,
    refunds.size && `${refunds.size} ${refunds.size === 1 ? 'refund' : 'refunds'}`,
  ].filter(Boolean);
  if (!waiting.length) return [];
  return moderators.map((to) => ({
    to,
    content: {
      title: `Waiting for you: ${waiting.join(' and ')}`,
      button: { label: 'Take a look', url: `${SITE}/moderation` },
      why: 'You get this because you moderate The Third Space. It comes each morning until nothing is waiting.',
    },
  }));
};
