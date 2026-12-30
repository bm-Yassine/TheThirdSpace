import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore';

import { getEventStart, hasEventEnded } from '../lib/eventTime';
import { whenAndWhere } from '../lib/eventPreview';
import { formatPrice } from '../lib/money';
import { fullPlace, type ExactPlace } from '../lib/place';
import {
  countedStatus,
  counterChanges,
  decideApprovalOutcome,
  decideJoinOutcome,
  decidePromotionOutcome,
  normalizeStatus,
} from '../lib/participation';
import type { AttendeeReason, AttendeeStatus } from '../lib/types';
import { sendEmails, type Email } from './_email';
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

/**
 * Something the person can be told, with the status code to say it with.
 *
 * Not called `code`: Firestore reads that on anything thrown inside a
 * transaction, takes 409 for "someone else is writing", and tries again for
 * three minutes before passing the refusal on.
 */
export class Refusal extends Error {
  constructor(
    message: string,
    readonly httpStatus = 400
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

type Row = { status?: unknown; reason?: unknown } | null | undefined;

const counters = (from: Row, to: Row) =>
  Object.fromEntries(
    Object.entries(counterChanges(countedStatus(from), countedStatus(to))).map(([field, by]) => [
      field,
      FieldValue.increment(by),
    ])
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

/** The activity with its address in place of its area, for whoever may know it. */
export const withAddress = async (db: Firestore, eventId: string, event: any): Promise<any> => {
  const place = await db.collection('events').doc(eventId).collection('place').doc('exact').get();
  return place.exists ? { ...event, location: fullPlace(place.data() as ExactPlace) } : event;
};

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

    const [row, profile, suspension, blocked] = await Promise.all([
      transaction.get(at.participant),
      transaction.get(at.profile),
      transaction.get(db.collection('suspensions').doc(uid)),
      transaction.get(db.collection('users').doc(event.createdBy).collection('blocked').doc(uid)),
    ]);
    if (suspension.exists) throw new Refusal('This account can’t join activities at the moment.', 403);
    // Without saying why: someone who has been blocked is never told so.
    if (blocked.exists) throw new Refusal('You can’t join this one.', 403);
    const existing = row.exists ? (row.data() as any) : null;
    const previous = existing ? normalizeStatus(existing.status) : null;

    // They were about to pay when the host made it free: the place is theirs.
    const freeNow = previous === 'pending' && existing.reason === 'payment' && costOf(event) <= 0;

    // Asking twice changes nothing. Being turned down does not stop someone
    // asking again.
    if (existing && previous !== 'declined' && !freeNow) {
      return { event, isNew: false, outcome: { status: previous!, reason: existing.reason || 'direct' } as Outcome };
    }

    const outcome = decideJoinOutcome({
      confirmedCount: Number(event.attendees || 0),
      maxAttendees: Number(event.maxAttendees || 0),
      cost: costOf(event),
      // Whoever was asked to pay had already been let in.
      requiresApproval: !!event.requiresApproval && !freeNow,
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
      joinedAt: freeNow ? existing.joinedAt : now,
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
    transaction.update(at.event, { ...counters(existing, outcome), updatedAt: now });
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
      transaction.update(at.event, { ...counters(row.data(), null), updatedAt: new Date() });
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
      return { event, outcome, changed: false, freedAPlace: false, owed: false };
    }
    if (answer === 'approve' && previous === 'confirmed') {
      return { event, outcome: { status: previous, reason: person.reason } as Outcome, changed: false, freedAPlace: false, owed: false };
    }
    if (answer === 'approve' && placesLeft(event) <= 0) {
      throw new Refusal('It’s full. Raise the number of places first, or remove someone.', 409);
    }

    const now = new Date();
    // Turned away after paying: their money is owed back, and coming again
    // would mean paying again.
    const owed = answer === 'decline' && hasPaid(person);
    const change = { ...outcome, ...(owed ? { paymentStatus: 'refund_due' } : {}), updatedAt: now };
    transaction.update(at.participant, change);
    transaction.set(at.commitment, change, { merge: true });
    transaction.update(at.event, { ...counters(person, outcome), updatedAt: now });
    return { event, outcome, changed: true, freedAPlace: previous === 'confirmed', owed };
  });

  if (result.changed) {
    const kind =
      answer === 'decline'
        ? 'request_declined'
        : result.outcome.reason === 'payment'
          ? 'payment_due'
          : 'request_approved';
    await notify(db, uid, forEvent(kind, eventId, result.event, { refund: result.owed }));
  }
  if (result.owed) await oweRefunds(db, eventId, 'removed', uid);
  if (result.freedAPlace) await promote(db, eventId, 1);
  return result.outcome;
};

/**
 * Moves up to `count` people off the waitlist, longest wait first.
 * Called when a place frees up, when the host makes more of them, and each
 * morning for places the last person offered one has not paid for.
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
      for (const [field, by] of Object.entries(counterChanges('waitlisted', countedStatus(outcome)))) {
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
 * Someone about to pay as the last place went. They go on the waitlist, as
 * though they had been there since they first asked.
 */
const backInLine = async (db: Firestore, eventId: string, uid: string): Promise<void> => {
  const at = refs(db, eventId, uid);
  await db.runTransaction(async (transaction) => {
    const [event, row] = await Promise.all([transaction.get(at.event), transaction.get(at.participant)]);
    const person = row.data() as any;
    if (!event.exists || person?.status !== 'pending' || person.reason !== 'payment') return;
    if (placesLeft(event.data()) > 0) return;

    const change = { status: 'waitlisted', reason: 'waitlist', updatedAt: new Date() };
    transaction.update(at.participant, change);
    transaction.set(at.commitment, change, { merge: true });
    transaction.update(at.event, counters(person, change));
  });
};

/**
 * Whether someone may go to checkout now. Asked before any money moves, so a
 * full or cancelled activity turns people away rather than charging them.
 */
export const readyToPay = async (db: Firestore, eventId: string, uid: string): Promise<any> => {
  const at = refs(db, eventId, uid);
  const [snapshot, row, suspension] = await Promise.all([
    at.event.get(), at.participant.get(), db.collection('suspensions').doc(uid).get(),
  ]);
  if (suspension.exists) throw new Refusal('This account can’t join activities at the moment.', 403);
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
    await backInLine(db, eventId, uid);
    throw new Refusal('The last place just went. You haven’t been charged, and you’re on the waitlist now.', 409);
  }
  return event;
};

// --- money to give back

export type RefundReason = 'cancelled' | 'removed' | 'twice';

export type Payment = {
  /** Stripe's checkout session, which is what makes it the same payment. */
  id: string;
  eventId: string;
  payerUid: string;
  amount: number;
  currency: string | null;
  paymentIntent: string | null;
};

/**
 * Marks payments as owed back. The money itself is returned by hand, from
 * Stripe; this is what makes sure nobody has to remember to.
 */
export const oweRefunds = async (
  db: Firestore,
  eventId: string,
  refundReason: RefundReason,
  payerUid?: string
): Promise<void> => {
  const all = await db.collection('payments').where('eventId', '==', eventId).get();
  await Promise.all(
    all.docs
      .filter((doc) => (doc.data() as any).status === 'completed')
      .filter((doc) => !payerUid || (doc.data() as any).payerUid === payerUid)
      .map((doc) => doc.ref.update({ status: 'refund_due', refundReason, updatedAt: new Date() }))
  );
};

/** The activity is back on, so whoever has not been refunded keeps their place. */
export const keepPayments = async (db: Firestore, eventId: string): Promise<void> => {
  const all = await db.collection('payments').where('eventId', '==', eventId).get();
  await Promise.all(
    all.docs
      .filter((doc) => (doc.data() as any).status === 'refund_due' && (doc.data() as any).refundReason === 'cancelled')
      .map((doc) => doc.ref.update({ status: 'completed', refundReason: null, updatedAt: new Date() }))
  );
};

/**
 * Writes down what Stripe took and gives the person their place.
 *
 * Asked for twice as a matter of course: Stripe repeats its webhook, and the
 * person coming back from checkout asks at the same moment. The payment's own
 * record settles it, in the same transaction, so a repeat changes nothing, not
 * even for someone the host has taken off the list since.
 *
 * Whoever has paid gets in, even if the last place went while they were typing
 * their card number: one chair too many is a smaller problem than a charge for
 * nothing. If there is nothing to get into, the money is owed back at once.
 */
export const recordPayment = async (db: Firestore, payment: Payment): Promise<void> => {
  const { eventId, payerUid } = payment;
  const at = refs(db, eventId, payerUid);
  const record = db.collection('payments').doc(payment.id);

  await db.runTransaction(async (transaction) => {
    const [recorded, snapshot, row, profile] = await Promise.all([
      transaction.get(record),
      transaction.get(at.event),
      transaction.get(at.participant),
      transaction.get(at.profile),
    ]);
    if (recorded.exists) return;

    const event = snapshot.exists ? (snapshot.data() as any) : null;
    const existing = row.exists ? (row.data() as any) : null;
    const turnedAway = !!existing && normalizeStatus(existing.status) === 'declined';
    const refundReason: RefundReason | null =
      !event || event.status !== 'active'
        ? 'cancelled'
        : hasPaid(existing)
          ? 'twice'
          : turnedAway
            ? 'removed'
            : null;

    const now = new Date();
    transaction.set(record, {
      ...payment,
      eventTitle: event?.title ?? null,
      method: 'stripe',
      status: refundReason ? 'refund_due' : 'completed',
      refundReason,
      createdAt: now,
      updatedAt: now,
    });
    // A cancelled activity still gets their name, in case it is put back on.
    if (!event || hasPaid(existing) || turnedAway) return;

    const settled = { status: 'confirmed', reason: 'direct', paymentStatus: 'completed', updatedAt: now };
    const person = (profile.data() as any) ?? {};
    transaction.set(
      at.participant,
      {
        // Someone who left while the payment was going through still paid.
        ...(existing
          ? {}
          : { uid: payerUid, name: person.displayName || 'User', photoURL: person.photoURL || null, joinedAt: now }),
        ...settled,
        // The host may change the price later; this is what this person paid.
        paidAmount: payment.amount,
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
      ...counters(existing, settled),
      updatedAt: now,
    });
  });
};

/** After the money has gone back: whoever still holds the place it paid for lets it go. */
export const markRefunded = async (db: Firestore, paymentId: string): Promise<void> => {
  const ref = db.collection('payments').doc(paymentId);
  const payment = (await ref.get()).data() as any;
  if (!payment) throw new Refusal('There’s no such payment.', 404);
  if (payment.status !== 'refund_due') throw new Refusal('That one isn’t waiting for a refund.', 409);
  await ref.update({ status: 'refunded', refundedAt: new Date(), updatedAt: new Date() });

  const at = refs(db, payment.eventId, payment.payerUid);
  await db.runTransaction(async (transaction) => {
    const [row, event] = await Promise.all([transaction.get(at.participant), transaction.get(at.event)]);
    if (!row.exists || !event.exists) return;
    const person = row.data() as any;
    const change = { paymentStatus: 'refunded', updatedAt: new Date() };
    if (person.paymentStatus === 'refund_due') {
      transaction.update(at.participant, change);
    } else if (
      payment.refundReason === 'cancelled' && hasPaid(person) && (event.data() as any).status !== 'active'
    ) {
      transaction.update(at.participant, { ...change, status: 'declined', reason: 'direct' });
      transaction.update(at.event, counters(person, { status: 'declined' }));
    }
  });
};

/** Everyone with a place or waiting for one: their own copy of it, and a word about it. */
export const tellEveryone = async (
  db: Firestore,
  eventId: string,
  event: any,
  kind: Notice['kind'],
  off: boolean,
  reason: string | ((person: { status: AttendeeStatus }) => string) = ''
): Promise<number> => {
  const people = (await db.collection('events').doc(eventId).collection('participants').get()).docs
    .map((doc) => ({ uid: doc.id, ...(doc.data() as any) }))
    .filter((person) => normalizeStatus(person.status) !== 'declined');

  // Collected and sent together: one request each would be more than the email
  // service accepts in a second.
  const outbox: Email[] = [];
  await Promise.all(
    people.map(async (person) => {
      await refs(db, eventId, person.uid).commitment.set(
        off
          ? { status: 'declined', reason: 'cancelled', updatedAt: new Date() }
          : { status: normalizeStatus(person.status), reason: person.reason || 'direct', updatedAt: new Date() },
        { merge: true }
      );
      const why = typeof reason === 'string' ? reason : reason({ status: normalizeStatus(person.status) });
      await notify(db, person.uid, forEvent(kind, eventId, event, { reason: why, refund: off && hasPaid(person) }), outbox);
    })
  );
  await sendEmails(outbox);
  return people.length;
};

/**
 * The time or the place moved: tells whoever has a place or is waiting.
 *
 * Remembers what they were last told, so pressing save again says nothing new.
 */
export const announceChange = async (db: Firestore, eventId: string, hostUid: string): Promise<number> => {
  const ref = db.collection('events').doc(eventId);
  const event = (await ref.get()).data() as any;
  if (!event) throw new Refusal('This activity no longer exists.', 404);
  if (event.createdBy !== hostUid) throw new Refusal('Only the host can do that.', 403);
  const exact = await withAddress(db, eventId, event);
  const news = `${event.startsAt ?? ''} ${exact.location ?? ''}`;
  if (event.status !== 'active' || hasEventEnded(event) || event.toldAbout === news) return 0;
  await ref.update({ toldAbout: news });
  // The address goes to whoever has a place; people still waiting get the area.
  return tellEveryone(
    db, eventId, event, 'event_updated', false,
    ({ status }) => `It’s now ${whenAndWhere(status === 'confirmed' ? exact : event)}.`
  );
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

  if (cancelled) await oweRefunds(db, eventId, 'cancelled');
  else await keepPayments(db, eventId);
  const notified = await tellEveryone(
    db, eventId, event, cancelled ? 'event_cancelled' : 'event_reopened', cancelled, reason.trim()
  );
  return { notified };
};

const millis = (value: any): number =>
  typeof value?.toMillis === 'function' ? value.toMillis() : new Date(value ?? 0).getTime();

/** Used by the daily job as well as here. */
export const startsAtMillis = (event: any): number => getEventStart(event)?.getTime() ?? 0;
