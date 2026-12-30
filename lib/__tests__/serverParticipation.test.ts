import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  Refusal,
  announceChange,
  decide,
  join,
  leave,
  markRefunded,
  promote,
  readyToPay,
  recordPayment,
  refill,
  setCancelled,
} from '../../api/_participation';
import { block, blockedBy } from '../../api/_blocking';
import { fakeFirestore } from './helpers/fakeFirestore';

const soon = () => new Date(Date.now() + 48 * 3_600_000).toISOString();

const world = (event: Record<string, any> = {}, extra: Record<string, any> = {}) => {
  const db = fakeFirestore({
    'events/e': {
      title: 'Supper club', createdBy: 'host', status: 'active', startsAt: soon(), durationMinutes: 120,
      attendees: 0, pendingCount: 0, waitlistCount: 0, maxAttendees: 2, cost: 0, requiresApproval: false,
      ...event,
    },
    ...Object.fromEntries(['ana', 'ben', 'cleo', 'dan'].map((uid) => [`users/${uid}`, { displayName: uid }])),
    ...extra,
  });
  const event_ = () => db.read('events/e')!;
  return {
    db: db as any,
    row: (uid: string) => db.read(`events/e/participants/${uid}`),
    mirror: (uid: string) => db.read(`users/${uid}/commitments/e`),
    counts: () => [event_().attendees, event_().pendingCount, event_().waitlistCount],
    told: (uid: string) => db.list(`users/${uid}/notifications/`).map((note) => note.kind),
    /** The counters must always equal what is really in the list. */
    checkCounters: () => {
      const rows = db.list('events/e/participants/');
      // Someone who only has to pay is in none of them.
      const count = (status: string) => rows.filter((row) => row.status === status && !(status === 'pending' && row.reason === 'payment')).length;
      assert.deepEqual(
        [event_().attendees, event_().pendingCount, event_().waitlistCount],
        [count('confirmed'), count('pending'), count('waitlisted')]
      );
    },
  };
};

/** Stripe telling us someone paid. The same `id` is the same payment, told again. */
const pay = (db: any, payerUid: string, id = `cs_${payerUid}`) =>
  recordPayment(db, { id, eventId: 'e', payerUid, amount: 20, currency: 'eur', paymentIntent: 'pi_1' });

const refuses = (run: Promise<unknown>, code: number, message: RegExp) =>
  assert.rejects(run, (error: any) => {
    assert.ok(error instanceof Refusal, `expected a Refusal, got ${error}`);
    assert.equal(error.httpStatus, code);
    // Firestore would retry it: see Refusal.
    assert.equal('code' in error, false);
    assert.match(error.message, message);
    return true;
  });

describe('joining', () => {
  it('gives a place at a free, open activity', async () => {
    const w = world();
    assert.deepEqual(await join(w.db, 'e', 'ana'), { status: 'confirmed', reason: 'direct' });
    assert.equal(w.row('ana')!.name, 'ana');
    assert.equal(w.mirror('ana')!.status, 'confirmed');
    w.checkCounters();
  });

  it('does nothing the second time', async () => {
    const w = world();
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ana');
    assert.deepEqual(w.counts(), [1, 0, 0]);
  });

  it('asks the host first when they approve people, and tells them', async () => {
    const w = world({ requiresApproval: true });
    assert.equal((await join(w.db, 'e', 'ana')).reason, 'approval');
    assert.deepEqual(w.told('host'), ['request_received']);
  });

  it('waitlists once it is full, paid or not', async () => {
    const w = world({ maxAttendees: 1, attendees: 1, cost: 20 });
    assert.deepEqual(await join(w.db, 'e', 'ana'), { status: 'waitlisted', reason: 'waitlist' });
  });

  it('refuses what cannot be joined', async () => {
    await refuses(join(world({ status: 'cancelled' }).db, 'e', 'ana'), 409, /cancelled/);
    await refuses(join(world({ status: 'removed' }).db, 'e', 'ana'), 409, /cancelled/);
    await refuses(join(world({ startsAt: '2020-01-01T10:00:00Z' }).db, 'e', 'ana'), 409, /ended/);
    await refuses(join(world().db, 'e', 'host'), 409, /hosting/);
    await refuses(join(world().db, 'nope', 'ana'), 404, /no longer exists/);
  });

  it('lets someone who was turned down ask again', async () => {
    const w = world({ requiresApproval: true });
    await join(w.db, 'e', 'ana');
    await decide(w.db, 'e', 'host', 'ana', 'decline');
    assert.equal((await join(w.db, 'e', 'ana')).status, 'pending');
    w.checkCounters();
  });
});

describe('the waitlist', () => {
  const full = async () => {
    const w = world();
    for (const uid of ['ana', 'ben', 'cleo', 'dan']) {
      await join(w.db, 'e', uid);
      await new Promise((done) => setTimeout(done, 2));
    }
    assert.deepEqual(w.counts(), [2, 0, 2]);
    return w;
  };

  it('moves the longest wait in when somebody leaves, and tells them', async () => {
    const w = await full();
    await leave(w.db, 'e', 'ana');
    assert.equal(w.row('cleo')!.status, 'confirmed');
    assert.equal(w.mirror('cleo')!.status, 'confirmed');
    assert.equal(w.row('dan')!.status, 'waitlisted');
    assert.deepEqual(w.told('cleo'), ['waitlist_promoted']);
    w.checkCounters();
  });

  it('does not move anyone when the person leaving was only waiting', async () => {
    const w = await full();
    await leave(w.db, 'e', 'cleo');
    assert.deepEqual(w.counts(), [2, 0, 1]);
    assert.equal(w.row('dan')!.status, 'waitlisted');
  });

  it('fills new places when the host makes room, and no more than that', async () => {
    const w = await full();
    await w.db.collection('events').doc('e').update({ maxAttendees: 3 });
    assert.equal(await refill(w.db, 'e', 'host'), 1);
    assert.deepEqual(w.counts(), [3, 0, 1]);
    await refuses(refill(w.db, 'e', 'ana'), 403, /host/);
  });

  it('asks for payment rather than handing out a free place', async () => {
    const w = world({ maxAttendees: 1, cost: 12 }, {
      'events/e/participants/ben': { uid: 'ben', status: 'waitlisted', reason: 'waitlist', paymentStatus: 'pending', joinedAt: new Date() },
    });
    await w.db.collection('events').doc('e').update({ waitlistCount: 1 });
    await promote(w.db, 'e', 1);
    assert.deepEqual([w.row('ben')!.status, w.row('ben')!.reason], ['pending', 'payment']);
    assert.deepEqual(w.told('ben'), ['payment_due']);
    w.checkCounters();
  });

  it('leaves a cancelled activity alone', async () => {
    const w = await full();
    await setCancelled(w.db, 'e', 'host', true);
    await leave(w.db, 'e', 'ana');
    assert.equal(w.row('cleo')!.status, 'waitlisted');
  });
});

describe('the host deciding', () => {
  it('lets someone in', async () => {
    const w = world({ requiresApproval: true });
    await join(w.db, 'e', 'ana');
    await decide(w.db, 'e', 'host', 'ana', 'approve');
    assert.equal(w.row('ana')!.status, 'confirmed');
    assert.deepEqual(w.told('ana'), ['request_approved']);
    w.checkCounters();
  });

  it('on a paid activity, a yes is the chance to pay, not a free place', async () => {
    const w = world({ requiresApproval: true, cost: 15 });
    await join(w.db, 'e', 'ana');
    const outcome = await decide(w.db, 'e', 'host', 'ana', 'approve');
    assert.deepEqual(outcome, { status: 'pending', reason: 'payment' });
    assert.deepEqual(w.told('ana'), ['payment_due']);
    w.checkCounters();
  });

  it('is only the host’s to do', async () => {
    const w = world({ requiresApproval: true });
    await join(w.db, 'e', 'ana');
    await refuses(decide(w.db, 'e', 'ana', 'ana', 'approve'), 403, /host/);
    assert.equal(w.row('ana')!.status, 'pending');
  });

  it('cannot go over the number of places', async () => {
    const w = world({ requiresApproval: true, maxAttendees: 1 });
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await decide(w.db, 'e', 'host', 'ana', 'approve');
    await refuses(decide(w.db, 'e', 'host', 'ben', 'approve'), 409, /full/);
  });

  it('gives a removed person’s place to whoever is next', async () => {
    const w = world({ maxAttendees: 1 });
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await decide(w.db, 'e', 'host', 'ana', 'decline');
    assert.equal(w.row('ben')!.status, 'confirmed');
    w.checkCounters();
  });

  it('says nothing twice', async () => {
    const w = world({ requiresApproval: true });
    await join(w.db, 'e', 'ana');
    await decide(w.db, 'e', 'host', 'ana', 'approve');
    await decide(w.db, 'e', 'host', 'ana', 'approve');
    assert.deepEqual(w.told('ana'), ['request_approved']);
  });
});

describe('paying', () => {
  it('confirms the place, once, however often Stripe says so', async () => {
    const w = world({ cost: 20 });
    assert.equal((await join(w.db, 'e', 'ana')).reason, 'payment');
    assert.equal((await readyToPay(w.db, 'e', 'ana')).cost, 20);
    await pay(w.db, 'ana');
    await pay(w.db, 'ana');
    assert.deepEqual([w.row('ana')!.status, w.row('ana')!.paymentStatus], ['confirmed', 'completed']);
    assert.deepEqual(w.counts(), [1, 0, 0]);
    w.checkCounters();
  });

  it('is refused before the money moves when there is no place to buy', async () => {
    const waiting = world({ cost: 20, requiresApproval: true });
    await join(waiting.db, 'e', 'ana');
    await refuses(readyToPay(waiting.db, 'e', 'ana'), 409, /isn’t a place/);

    const w = world({ cost: 20, maxAttendees: 1 });
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await pay(w.db, 'ben');
    await refuses(readyToPay(w.db, 'e', 'ana'), 409, /haven’t been charged/);
    await refuses(readyToPay(w.db, 'e', 'ben'), 409, /already paid/);
    await refuses(readyToPay(world().db, 'e', 'ana'), 409, /free/);
  });

  it('still gives a place to someone charged as the last one went', async () => {
    const w = world({ cost: 20, maxAttendees: 1 });
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await pay(w.db, 'ben');
    await pay(w.db, 'ana');
    assert.equal(w.row('ana')!.status, 'confirmed');
    w.checkCounters();
  });

  it('still gives a place to someone who left while paying', async () => {
    const w = world({ cost: 20 });
    await join(w.db, 'e', 'ana');
    await leave(w.db, 'e', 'ana');
    await pay(w.db, 'ana');
    assert.equal(w.row('ana')!.name, 'ana');
    assert.equal(w.mirror('ana')!.status, 'confirmed');
    w.checkCounters();
  });
});

describe('waiting to pay', () => {
  it('is nothing for the host to answer, and not a place', async () => {
    const w = world({ cost: 20 });
    await join(w.db, 'e', 'ana');
    assert.deepEqual(w.counts(), [0, 0, 0]);
    await leave(w.db, 'e', 'ana');
    assert.deepEqual(w.counts(), [0, 0, 0]);
  });

  it('becomes the waitlist when the last place goes first, ahead of whoever asked later', async () => {
    const w = world({ cost: 20, maxAttendees: 1 });
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await pay(w.db, 'ben');
    await join(w.db, 'e', 'cleo');
    await refuses(readyToPay(w.db, 'e', 'ana'), 409, /on the waitlist now/);
    assert.deepEqual([w.row('ana')!.status, w.mirror('ana')!.status], ['waitlisted', 'waitlisted']);
    w.checkCounters();

    await leave(w.db, 'e', 'ben');
    assert.deepEqual([w.row('ana')!.reason, w.row('cleo')!.status], ['payment', 'waitlisted']);
    w.checkCounters();
  });

  it('turns into a place when the host makes it free', async () => {
    const w = world({ cost: 20, maxAttendees: 1, requiresApproval: true });
    await join(w.db, 'e', 'ana');
    await decide(w.db, 'e', 'host', 'ana', 'approve');
    await w.db.collection('events').doc('e').update({ cost: 0 });
    assert.equal((await join(w.db, 'e', 'ana')).status, 'confirmed');
    assert.equal(w.row('ana')!.paymentStatus, 'not_required');
    w.checkCounters();
  });

  it('writes down what each person paid, whatever the price is later', async () => {
    const w = world({ cost: 20 });
    await join(w.db, 'e', 'ana');
    await pay(w.db, 'ana');
    await w.db.collection('events').doc('e').update({ cost: 35 });
    assert.equal(w.row('ana')!.paidAmount, 20);
  });
});

describe('giving money back', () => {
  const paidUp = async () => {
    const w = world({ cost: 20 });
    for (const uid of ['ana', 'ben']) {
      await join(w.db, 'e', uid);
      await pay(w.db, uid);
    }
    return { ...w, payment: (id: string) => (w.db as any).read(`payments/cs_${id}`) };
  };

  it('is owed when the host turns away someone who paid, and a repeat from Stripe does not let them back in', async () => {
    const w = await paidUp();
    await decide(w.db, 'e', 'host', 'ana', 'decline');
    assert.deepEqual([w.payment('ana').status, w.payment('ana').refundReason], ['refund_due', 'removed']);
    assert.equal(w.payment('ben').status, 'completed');

    await pay(w.db, 'ana');
    assert.equal(w.row('ana')!.status, 'declined');
    assert.equal(w.payment('ana').status, 'refund_due');
    w.checkCounters();

    await markRefunded(w.db, 'cs_ana');
    assert.equal(w.payment('ana').status, 'refunded');
    await refuses(markRefunded(w.db, 'cs_ana'), 409, /isn’t waiting/);
    // Coming again means paying again.
    assert.equal((await join(w.db, 'e', 'ana')).reason, 'payment');
  });

  it('is owed to everyone when it is called off, and no longer when it is back on', async () => {
    const w = await paidUp();
    await setCancelled(w.db, 'e', 'host', true);
    assert.deepEqual([w.payment('ana').status, w.payment('ben').status], ['refund_due', 'refund_due']);
    await markRefunded(w.db, 'cs_ana');
    await setCancelled(w.db, 'e', 'host', false);
    assert.deepEqual([w.payment('ana').status, w.payment('ben').status], ['refunded', 'completed']);
    assert.deepEqual([w.row('ana')!.status, w.row('ben')!.status], ['declined', 'confirmed']);
    w.checkCounters();
  });

  it('is owed at once for money that arrives with nothing to pay for', async () => {
    const off = world({ cost: 20 });
    await join(off.db, 'e', 'ana');
    await setCancelled(off.db, 'e', 'host', true);
    await pay(off.db, 'ana');
    assert.equal((off.db as any).read('payments/cs_ana').refundReason, 'cancelled');

    const away = world({ cost: 20 });
    await join(away.db, 'e', 'ana');
    await decide(away.db, 'e', 'host', 'ana', 'decline');
    await pay(away.db, 'ana');
    assert.equal((away.db as any).read('payments/cs_ana').refundReason, 'removed');
    assert.equal(away.row('ana')!.status, 'declined');

    const twice = await paidUp();
    await pay(twice.db, 'ana', 'cs_again');
    assert.equal(twice.payment('again').refundReason, 'twice');
    await markRefunded(twice.db, 'cs_again');
    assert.equal(twice.row('ana')!.status, 'confirmed');
    twice.checkCounters();
  });
});

describe('moving it', () => {
  it('tells people once per change', async () => {
    const w = world({ location: 'Canal Saint-Martin' });
    await join(w.db, 'e', 'ana');
    await refuses(announceChange(w.db, 'e', 'ana'), 403, /host/);
    assert.equal(await announceChange(w.db, 'e', 'host'), 1);
    assert.equal(await announceChange(w.db, 'e', 'host'), 0);
    assert.deepEqual(w.told('ana'), ['event_updated']);
  });

  it('gives the address to whoever has a place, and the area to people still waiting', async () => {
    const w = world(
      { location: '75011 Paris', maxAttendees: 1 },
      { 'events/e/place/exact': { location: 'Le Perchoir', address: '14 Rue Crespin du Gast, 75011 Paris' } }
    );
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await announceChange(w.db, 'e', 'host');
    const [ana, ben] = ['ana', 'ben'].map((uid) => (w.db as any).list(`users/${uid}/notifications/`)[0].body);
    assert.match(ana, /Le Perchoir, 14 Rue Crespin du Gast, 75011 Paris/);
    assert.match(ben, /, 75011 Paris/);
    assert.doesNotMatch(ben, /Perchoir|Crespin/);
  });
});

describe('blocking someone', () => {
  it('frees their place for the next person, and keeps them out without saying why', async () => {
    const w = world({ maxAttendees: 1 });
    await join(w.db, 'e', 'ana');
    await join(w.db, 'e', 'ben');
    await block(w.db, 'host', 'ana');
    assert.deepEqual([w.row('ana')!.status, w.row('ben')!.status], ['declined', 'confirmed']);
    assert.deepEqual(w.told('ana'), ['request_declined']);
    await refuses(join(w.db, 'e', 'ana'), 403, /^You can’t join this one\.$/);
    assert.deepEqual(await blockedBy(w.db, 'ana'), ['host']);
    assert.deepEqual(await blockedBy(w.db, 'ben'), []);
    w.checkCounters();
  });

  it('owes back what they paid, and leaves what is already over alone', async () => {
    const paid = world({ cost: 20 });
    await join(paid.db, 'e', 'ana');
    await pay(paid.db, 'ana');
    await block(paid.db, 'host', 'ana');
    assert.equal((paid.db as any).read('payments/cs_ana').status, 'refund_due');

    const over = world({ startsAt: new Date(Date.now() - 48 * 3_600_000).toISOString() }, {
      'events/e/participants/ana': { uid: 'ana', status: 'confirmed' },
    });
    await block(over.db, 'host', 'ana');
    assert.equal(over.row('ana')!.status, 'confirmed');
  });

  it('is not something to do to yourself', async () => {
    await refuses(block(world().db, 'ana', 'ana'), 400, /yourself/);
  });
});

describe('calling it off', () => {
  it('tells everyone with a stake in it, and can be undone', async () => {
    const w = world();
    for (const uid of ['ana', 'ben', 'cleo']) await join(w.db, 'e', uid);
    assert.deepEqual(await setCancelled(w.db, 'e', 'host', true, 'The oven died'), { notified: 3 });
    assert.equal(w.mirror('ana')!.status, 'declined');
    assert.deepEqual(w.told('cleo'), ['event_cancelled']);

    await setCancelled(w.db, 'e', 'host', false);
    assert.deepEqual([w.mirror('ana')!.status, w.mirror('cleo')!.status], ['confirmed', 'waitlisted']);
    assert.deepEqual(w.told('ana'), ['event_cancelled', 'event_reopened']);
  });

  it('is only the host’s to do, and says it once', async () => {
    const w = world();
    await join(w.db, 'e', 'ana');
    await refuses(setCancelled(w.db, 'e', 'ana', true), 403, /host/);
    await setCancelled(w.db, 'e', 'host', true);
    assert.deepEqual(await setCancelled(w.db, 'e', 'host', true), { notified: 0 });
  });

  it('cannot bring back something a moderator took down', async () => {
    await refuses(setCancelled(world({ status: 'removed' }).db, 'e', 'host', false), 409, /taken down/);
  });
});
