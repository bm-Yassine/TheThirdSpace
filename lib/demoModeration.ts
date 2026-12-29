import type { ModerationAction, ModerationQueue } from './moderation';

/** Something to moderate in demo mode. */
const queue: ModerationQueue = {
  reported: [
    {
      targetType: 'event', targetId: 'demo-reported', title: 'Guaranteed income masterclass',
      detail: 'Hosted by Max Profit. Learn how to earn from home. Bring cash.', ownerUid: 'demo-max', state: 'up',
      reports: [
        { reason: 'scam', details: 'He asks for a deposit in private messages.', createdAt: Date.now() - 3 * 3_600_000 },
        { reason: 'spam', details: '', createdAt: Date.now() - 26 * 3_600_000 },
      ],
    },
    {
      targetType: 'user', targetId: 'demo-tom', title: 'Tom Okafor', detail: '', ownerUid: 'demo-tom', state: 'up',
      reports: [{ reason: 'other', details: 'Did not show up.', createdAt: Date.now() - 50 * 3_600_000 }],
    },
  ],
  refunds: [
    { id: 'demo-pay', amount: 18, who: 'Priya Raman', eventTitle: 'Natural wine tasting', why: 'It was called off', stripeUrl: 'https://dashboard.stripe.com/' },
  ],
  removed: [],
  suspended: [],
};

export const demoModerate = (action: ModerationAction, id?: string): ModerationQueue => {
  const thing = queue.reported.find((item) => item.targetId === id || item.ownerUid === id);
  if (action === 'refunded') queue.refunds = queue.refunds.filter((refund) => refund.id !== id);
  if (action === 'letBack') queue.suspended = queue.suspended.filter((person) => person.uid !== id);
  if (action === 'putBack') queue.removed = queue.removed.filter((event) => event.id !== id);
  if (action === 'takeDown' && thing) queue.removed.push({ id: id!, title: thing.title });
  if (action === 'suspend' && thing) {
    queue.suspended.push({ uid: id!, name: thing.targetType === 'user' ? thing.title : 'Max Profit' });
  }
  if (['dismiss', 'takeDown', 'suspend'].includes(action)) {
    queue.reported = queue.reported.filter((item) => item !== thing);
  }
  return { ...queue };
};
