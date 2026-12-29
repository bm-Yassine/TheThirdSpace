import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';

import { getEventStart, hasEventEnded } from '../lib/eventTime';
import { formatPrice } from '../lib/money';
import {
  counterChanges,
  decideApprovalOutcome,
  decideJoinOutcome,
  decidePromotionOutcome,
  normalizeStatus,
} from '../lib/participation';
import type { AttendeeReason, AttendeeStatus } from '../lib/types';
import { notify, type Notice } from './_notify';

/**
 * Who is in, who is waiting, and who has paid.
 *
 * Every change to participation happens here, on the server. It used to happen
 * in the browser, which could not work: moving the next person off the
 * waitlist means writing to *their* record, which the security rules rightly
 * refuse, so nobody was ever promoted; and a person allowed to edit their own
 * record could mark themselves approved and paid.
 *
 * Three things are kept in step in one transaction: the participant row, the
 * counters on the activity, and the person's own copy of the row.
 */

/** Something the person can be told, with the status code to say it with. */
export class Refusal extends Error {
  constructor(
    message: string,
    readonly code = 400
  ) {
    super(message);
  }
}

export type Outcome = { status: AttendeeStatus; reason: AttendeeReason };

const refs = (db: Firestore, eventId: string, uid: string) => {
  const event = db.collection('events').doc(eventId);
  return {
    event,
    participant: event.collection('participants').doc(uid),
    commitment: db.collection('users').doc(uid).collection('commitments').doc(eventId),
    profile: db.collection('users').doc(uid),
  };
};

const counters = (from: AttendeeStatus | null, to: AttendeeStatus | null) =>
  Object.fromEntries(
    Object.entries(counterChanges(from, to)).map(([field, by]) => [field, FieldValue.increment(by)])
  );

const costOf = (event: any) => Number(event.cost || 0);
const hasPaid = (row: any) => row?.paymentStatus === 'completed';
const placesLeft = (event: any) => {
  const capacity = Number(event.maxAttendees || 0);
  return capacity > 0 ? capacity - Number(event.attendees || 0) : Infinity;
};

const forEvent = (kind: Notice['kind'], eventId: string, event: any, extra = {}): Notice => ({
  kind,
  context: { eventTitle: event.title, price: formatPrice(event.cost), ...extra },
  route: '/activity_detail',
  params: { eventId },
});

const loadOpenEvent = async (transaction: Transaction, ref: FirebaseFirestore.DocumentReference) => {
  const snapshot = await transaction.get(ref);
  if (!snapshot.exists) throw new Refusal('This activity no longer exists.', 404);
  const event = snapshot.data() as any;
  if (event.status !== 'active') throw new Refusal('This activity has been cancelled.', 409);
  if (hasEventEnded(event)) throw new Refusal('This activity has already ended.', 409);
  return event;
};

export const join = async (db: Firestore, eventId: string, uid: string): Promise<Outcome> => {
  const at = refs(db, eventId, uid);

  const result = await db.runTransaction(async (transaction) => {
    const event = await loadOpenEvent(transaction, at.event);
    if (event.createdBy === uid) throw new Refusal('You’re hosting this one.', 409);

    const [row, profile] = await Promise.all([
      transaction.get(at.participant),
      transaction.get(at.profile),
    ]);
    const existing = row.exists ? (row.data() as any) : null;
    const previous = existing ? normalizeStatus(existing.status) : null;

    // Asking twice changes nothing. Being turned down does not stop someone
    // asking again.
    if (existing && previous !== 'declined') {
      return { event, isNew: false, outcome: { status: previous!, reason: existing.reason || 'direct' } as Outcome };
    }

    const outcome = decideJoinOutcome({
      confirmedCount: Number(event.attendees || 0),
      maxAttendees: Number(event.maxAttendees || 0),
      cost: costOf(event),
      requiresApproval: !!event.requiresApproval,
      paymentCompleted: hasPaid(existing),
    });
    const paymentStatus =
      costOf(event) <= 0 ? 'not_required' : hasPaid(existing) ? 'completed' : 'pending';
    const now = new Date();
    const person = profile.exists ? (profile.data() as any) : {};

    transaction.set(at.participant, {
      uid,
      name: person.displayName || 'User',
      photoURL: person.photoURL || null,
      ...outcome,
      paymentStatus,
      joinedAt: now,
      updatedAt: now,
    });
    transaction.set(at.commitment, {
      eventId,
      ...outcome,
      paymentStatus,
      eventTitle: event.title || 'Untitled activity',
      eventStartsAt: event.startsAt || null,
      organizerUid: event.createdBy || null,
      committedAt: now,
      updatedAt: now,
    });
    transaction.update(at.event, { ...counters(previous, outcome.status), updatedAt: now });
    return { event, isNew: true, outcome, name: person.displayName };
  });

  if (result.isNew && result.outcome.reason === 'approval' && result.event.createdBy) {
    await notify(db, result.event.createdBy, {
      ...forEvent('request_received', eventId, result.event, { personName: result.name }),
      route: '/manage_event',
    });
  }
  return result.outcome;
};

export const leave = async (db: Firestore, eventId: string, uid: string): Promise<void> => {
  const at = refs(db, eventId, uid);

  const freedAPlace = await db.runTransaction(async (transaction) => {
    const [row, event] = await Promise.all([
      transaction.get(at.participant),
      transaction.get(at.event),
    ]);
    transaction.delete(at.commitment);
    if (!row.exists) return false;

    const previous = normalizeStatus((row.data() as any).status);
    transaction.delete(at.participant);
    if (event.exists) {
      transaction.update(at.event, { ...counters(previous, null), updatedAt: new Date() });
    }
    return previous === 'confirmed';
  });

  if (freedAPlace) await promote(db, eventId, 1);
};

/** The host's answer to someone: yes, no, or no longer. */
export const decide = async (
  db: Firestore,
  eventId: string,
  hostUid: string,
  uid: string,
  answer: 'approve' | 'decline'
): Promise<Outcome> => {
  const at = refs(db, eventId, uid);

  const result = await db.runTransaction(async (transaction) => {
    const [eventSnapshot, row] = await Promise.all([
      transaction.get(at.event),
      transaction.get(at.participant),
    ]);
    if (!eventSnapshot.exists) throw new Refusal('This activity no longer exists.', 404);
    const event = eventSnapshot.data() as any;
    if (event.createdBy !== hostUid) throw new Refusal('Only the host can do that.', 403);
    if (!row.exists) throw new Refusal('They’re no longer on the list.', 404);

    const person = row.data() as any;
    const previous = normalizeStatus(person.status);
    const outcome: Outcome =
      answer === 'decline'
        ? { status: 'declined', reason: 'approval' }
        : decideApprovalOutcome({ cost: costOf(event), paymentCompleted: hasPaid(person) });

    if (previous === outcome.status && (person.reason || 'direct') === outcome.reason) {
      return { event, outcome, changed: false, freedAPlace: false };
    }
    if (answer === 'approve' && previous === 'confirmed') {
      return { event, outcome: { status: previous, reason: person.reason } as Outcome, changed: false, freedAPlace: false };
    }
    if (answer === 'approve' && placesLeft(event) <= 0) {
      throw new Refusal('It’s full. Raise the number of places first, or remove someone.', 409);
    }

    const now = new Date();
    transaction.update(at.participant, { ...outcome, updatedAt: now });
    transaction.set(at.commitment, { ...outcome, updatedAt: now }, { merge: true });
    transaction.update(at.event, { ...counters(previous, outcome.status), updatedAt: now });
    return { event, outcome, changed: true, freedAPlace: previous === 'confirmed' };
  });

  if (result.changed) {
    const kind =
      answer === 'decline'
        ? 'request_declined'
        : result.outcome.reason === 'payment'
          ? 'payment_due'
          : 'request_approved';
    await notify(db, uid, forEvent(kind, eventId, result.event));
  }
  if (result.freedAPlace) await promote(db, eventId, 1);
  return result.outcome;
};

/**
 * Moves up to `count` people off the waitlist, longest wait first.
 * Called when a place frees up, or when the host makes more of them.
 */
export const promote = async (db: Firestore, eventId: string, count: number): Promise<string[]> => {
  const eventRef = db.collection('events').doc(eventId);

  const moved = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(eventRef);
    if (!snapshot.exists) return [];
    const event = snapshot.data() as any;
    if (event.status !== 'active' || hasEventEnded(event)) return [];

    const waiting = await transaction.get(
      eventRef.collection('participants').where('status', '==', 'waitlisted')
    );
    const next = waiting.docs
      .map((doc) => ({ uid: doc.id, row: doc.data() as any }))
      .sort((a, b) => millis(a.row.joinedAt) - millis(b.row.joinedAt))
      .slice(0, Math.max(0, Math.min(count, placesLeft(event))));

    const now = new Date();
    const change: Record<string, number> = {};
    const results = next.map(({ uid, row }) => {
      const at = refs(db, eventId, uid);
      const outcome = decidePromotionOutcome({
        cost: costOf(event),
        paymentCompleted: hasPaid(row),
        requiresApproval: !!event.requiresApproval,
      });
      transaction.update(at.participant, { ...outcome, updatedAt: now });
      transaction.set(at.commitment, { ...outcome, updatedAt: now }, { merge: true });
      for (const [field, by] of Object.entries(counterChanges('waitlisted', outcome.status))) {
        change[field] = (change[field] || 0) + by;
      }
      return { uid, outcome, event };
    });

    if (results.length) {
      transaction.update(eventRef, {
        ...Object.fromEntries(Object.entries(change).map(([field, by]) => [field, FieldValue.increment(by)])),
        updatedAt: now,
      });
    }
    return results;
  });

  await Promise.all(
    moved.map(({ uid, outcome, event }) =>
      notify(
        db,
        uid,
        forEvent(outcome.reason === 'payment' ? 'payment_due' : 'waitlist_promoted', eventId, event)
      )
    )
  );
  return moved.map(({ uid }) => uid);
};

/** After the host raises the number of places. */
export const refill = async (db: Firestore, eventId: string, hostUid: string): Promise<number> => {
  const snapshot = await db.collection('events').doc(eventId).get();
  const event = snapshot.data() as any;
  if (!event) throw new Refusal('This activity no longer exists.', 404);
  if (event.createdBy !== hostUid) throw new Refusal('Only the host can do that.', 403);
  const room = Math.min(placesLeft(event), Number(event.waitlistCount || 0));
  return room > 0 ? (await promote(db, eventId, room)).length : 0;
};

/**
 * Whether someone may go to checkout now. Asked before any money moves, so a
 * full or cancelled activity turns people away rather than charging them.
 */
export const readyToPay = async (db: Firestore, eventId: string, uid: string): Promise<any> => {
  const at = refs(db, eventId, uid);
  const [snapshot, row] = await Promise.all([at.event.get(), at.participant.get()]);
  if (!snapshot.exists) throw new Refusal('This activity no longer exists.', 404);
  const event = snapshot.data() as any;
  const person = row.data() as any;

  if (event.status !== 'active') throw new Refusal('This activity has been cancelled.', 409);
  if (hasEventEnded(event)) throw new Refusal('This activity has already ended.', 409);
  if (costOf(event) <= 0) throw new Refusal('This activity is free.', 409);
  if (hasPaid(person)) throw new Refusal('You’ve already paid for this one.', 409);
  if (!person || normalizeStatus(person.status) !== 'pending' || person.reason !== 'payment') {
    throw new Refusal('There isn’t a place waiting for your payment.', 409);
  }
  if (placesLeft(event) <= 0) {
    throw new Refusal('The last place just went. You haven’t been charged.', 409);
  }
  return event;
};

/**
 * Records that Stripe has taken someone's money and gives them their place.
 *
 * Safe to run twice: Stripe repeats its webhook, and the person returning from
 * checkout asks for the same thing at the same moment. Whoever has paid gets
 * in, even if the last place went while they were typing their card number —
 * one chair too many is a smaller problem than a charge for nothing.
 */
export const settlePayment = async (db: Firestore, eventId: string, uid: string): Promise<void> => {
  const at = refs(db, eventId, uid);

  await db.runTransaction(async (transaction) => {
    const [snapshot, row, profile] = await Promise.all([
      transaction.get(at.event),
      transaction.get(at.participant),
      transaction.get(at.profile),
    ]);
    if (!snapshot.exists) return;
    const existing = row.exists ? (row.data() as any) : null;
    if (hasPaid(existing)) return;

    const now = new Date();
    const event = snapshot.data() as any;
    const settled = { status: 'confirmed', reason: 'direct', paymentStatus: 'completed', updatedAt: now };
    transaction.set(
      at.participant,
      {
        // Someone who left while the payment was going through still paid.
        ...(existing ? {} : { uid, name: (profile.data() as any)?.displayName || 'User', photoURL: (profile.data() as any)?.photoURL || null, joinedAt: now }),
        ...settled,
      },
      { merge: true }
    );
    transaction.set(
      at.commitment,
      {
        eventId,
        eventTitle: event.title || 'Untitled activity',
        eventStartsAt: event.startsAt || null,
        organizerUid: event.createdBy || null,
        ...(existing ? {} : { committedAt: now }),
        ...settled,
      },
      { merge: true }
    );
    transaction.update(at.event, {
      ...counters(existing ? normalizeStatus(existing.status) : null, 'confirmed'),
      updatedAt: now,
    });
  });
};

/** Calls an activity off, or back on, and tells everyone with a stake in it. */
export const setCancelled = async (
  db: Firestore,
  eventId: string,
  hostUid: string,
  cancelled: boolean,
  reason = ''
): Promise<{ notified: number }> => {
  const ref = db.collection('events').doc(eventId);
  const event = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new Refusal('This activity no longer exists.', 404);
    const data = snapshot.data() as any;
    if (data.createdBy !== hostUid) throw new Refusal('Only the host can do that.', 403);
    if (data.status === 'removed') throw new Refusal('This activity was taken down.', 409);
    if ((data.status === 'cancelled') === cancelled) return null;
    transaction.update(ref, {
      status: cancelled ? 'cancelled' : 'active',
      cancelledAt: cancelled ? new Date() : null,
      cancellationReason: cancelled ? reason.trim().slice(0, 300) : '',
      updatedAt: new Date(),
    });
    return data;
  });
  if (!event) return { notified: 0 };

  const people = (await ref.collection('participants').get()).docs
    .map((doc) => ({ uid: doc.id, ...(doc.data() as any) }))
    .filter((person) => normalizeStatus(person.status) !== 'declined');

  await Promise.all(
    people.map(async (person) => {
      await db
        .collection('users').doc(person.uid)
        .collection('commitments').doc(eventId)
        .set(
          cancelled
            ? { status: 'declined', reason: 'cancelled', updatedAt: new Date() }
            : { status: normalizeStatus(person.status), reason: person.reason || 'direct', updatedAt: new Date() },
          { merge: true }
        );
      await notify(
        db,
        person.uid,
        forEvent(cancelled ? 'event_cancelled' : 'event_reopened', eventId, event, { reason: reason.trim() })
      );
    })
  );
  return { notified: people.length };
};

const millis = (value: any): number =>
  typeof value?.toMillis === 'function' ? value.toMillis() : new Date(value ?? 0).getTime();

/** Used by the daily job as well as here. */
export const startsAtMillis = (event: any): number => getEventStart(event)?.getTime() ?? 0;
