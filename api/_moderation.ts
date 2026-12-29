import type { Firestore } from 'firebase-admin/firestore';

import { hasEventEnded } from '../lib/eventTime';
import type { ModerationQueue, ReportedThing } from '../lib/moderation';
import { millis } from '../lib/unread';
import { notify } from './_notify';
import { Refusal, keepPayments, oweRefunds, tellEveryone, type RefundReason } from './_participation';

/** What the moderation page shows and does. See ./moderation for who may. */

const REFUND_REASONS: Record<RefundReason, string> = {
  cancelled: 'It was called off',
  removed: 'The host took them off the list',
  twice: 'They paid twice',
};

const nameOf = async (db: Firestore, uid: string | null): Promise<string> =>
  uid ? (((await db.collection('users').doc(uid).get()).data() as any)?.displayName ?? 'Closed account') : 'Unknown';

export const loadQueue = async (db: Firestore): Promise<ModerationQueue> => {
  const [reports, refunds, suspensions, removed] = await Promise.all([
    db.collection('reports').where('status', '==', 'open').get(),
    db.collection('payments').where('status', '==', 'refund_due').get(),
    db.collection('suspensions').get(),
    db.collection('events').where('status', '==', 'removed').get(),
  ]);
  const stopped = new Set(suspensions.docs.map((doc) => doc.id));

  // One entry per thing, however many people reported it.
  const byTarget = new Map<string, any[]>();
  for (const doc of reports.docs) {
    const report = doc.data() as any;
    const key = `${report.targetType} ${report.targetId}`;
    byTarget.set(key, [...(byTarget.get(key) ?? []), report]);
  }

  const reported = await Promise.all(
    [...byTarget.values()].map(async (group): Promise<ReportedThing> => {
      const { targetType, targetId } = group[0];
      const said = group
        // Who reported it is left out: it does not change what to do about it.
        .map((report) => ({
          reason: String(report.reason ?? ''),
          details: String(report.details ?? ''),
          createdAt: millis(report.createdAt),
        }))
        .sort((a, b) => b.createdAt - a.createdAt);

      if (targetType === 'event') {
        const event = (await db.collection('events').doc(targetId).get()).data() as any;
        return {
          targetType,
          targetId,
          title: event?.title ?? 'Deleted activity',
          detail: event ? `Hosted by ${event.organizer?.name ?? 'someone'}. ${event.description ?? ''}`.slice(0, 400) : '',
          ownerUid: event?.createdBy ?? null,
          state: !event ? 'gone' : event.status === 'removed' ? 'removed' : 'up',
          reports: said,
        };
      }
      const person = (await db.collection('users').doc(targetId).get()).data() as any;
      return {
        targetType,
        targetId,
        title: person?.displayName ?? 'Closed account',
        detail: String(person?.bio ?? ''),
        ownerUid: person ? targetId : null,
        state: !person ? 'gone' : stopped.has(targetId) ? 'suspended' : 'up',
        reports: said,
      };
    })
  );
  // Most reported first.
  reported.sort((a, b) => b.reports.length - a.reports.length || b.reports[0].createdAt - a.reports[0].createdAt);

  return {
    reported,
    refunds: await Promise.all(
      refunds.docs.map(async (doc) => {
        const payment = doc.data() as any;
        return {
          id: doc.id,
          amount: Number(payment.amount) || 0,
          who: await nameOf(db, payment.payerUid),
          eventTitle: payment.eventTitle ?? 'An activity',
          why: REFUND_REASONS[payment.refundReason as RefundReason] ?? 'It was called off',
          stripeUrl: payment.paymentIntent
            ? `https://dashboard.stripe.com/${doc.id.startsWith('cs_test_') ? 'test/' : ''}payments/${encodeURIComponent(payment.paymentIntent)}`
            : null,
        };
      })
    ),
    removed: removed.docs.map((doc) => ({ id: doc.id, title: (doc.data() as any).title ?? 'Untitled' })),
    suspended: await Promise.all(
      suspensions.docs.map(async (doc) => ({ uid: doc.id, name: await nameOf(db, doc.id) }))
    ),
  };
};

/** Closes every open report about one thing. */
export const closeReports = async (
  db: Firestore,
  targetId: string,
  outcome: 'dismissed' | 'removed' | 'suspended'
): Promise<void> => {
  const reports = await db.collection('reports').where('targetId', '==', targetId).get();
  await Promise.all(
    reports.docs
      .filter((doc) => (doc.data() as any).status === 'open')
      .map((doc) => doc.ref.update({ status: outcome, closedAt: new Date() }))
  );
};

/** Takes an activity down: hidden everywhere, everyone told, payments owed back. */
export const takeDown = async (db: Firestore, eventId: string): Promise<void> => {
  const ref = db.collection('events').doc(eventId);
  const event = (await ref.get()).data() as any;
  if (!event) throw new Refusal('That activity is already gone.', 404);
  if (event.status !== 'removed') {
    // What it was before, so putting it back does not revive a cancelled one.
    await ref.update({ status: 'removed', statusBefore: event.status, updatedAt: new Date() });
    await oweRefunds(db, eventId, 'cancelled');
    if (event.status === 'active') await tellEveryone(db, eventId, event, 'event_removed', true);
    if (event.createdBy) {
      await notify(db, event.createdBy, {
        kind: 'event_removed',
        context: { eventTitle: event.title, reason: 'It didn’t follow our rules. Write to us if you think that’s a mistake.' },
        route: '/legal',
        params: { tab: 'terms' },
      });
    }
  }
  await closeReports(db, eventId, 'removed');
};

export const putBack = async (db: Firestore, eventId: string): Promise<void> => {
  const ref = db.collection('events').doc(eventId);
  const event = (await ref.get()).data() as any;
  if (event?.status !== 'removed') throw new Refusal('That activity isn’t taken down.', 409);
  const status = event.statusBefore ?? 'active';
  await ref.update({ status, statusBefore: null, updatedAt: new Date() });
  if (status !== 'active') return;
  await keepPayments(db, eventId);
  await tellEveryone(db, eventId, event, 'event_reopened', false);
};

/** Stops someone hosting, joining and writing, and takes down what they have coming up. */
export const suspend = async (db: Firestore, uid: string): Promise<{ takenDown: number }> => {
  await db.collection('suspensions').doc(uid).set({ since: new Date() });
  const hosted = await db.collection('events').where('createdBy', '==', uid).get();
  const ahead = hosted.docs.filter((doc) => (doc.data() as any).status === 'active' && !hasEventEnded(doc.data()));
  for (const doc of ahead) await takeDown(db, doc.id);
  await closeReports(db, uid, 'suspended');
  return { takenDown: ahead.length };
};

export const letBack = async (db: Firestore, uid: string): Promise<void> => {
  await db.collection('suspensions').doc(uid).delete();
};
