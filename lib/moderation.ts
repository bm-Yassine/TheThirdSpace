/** What the moderation page and the server say to each other. */

export const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment or abuse' },
  { id: 'unsafe', label: 'Unsafe or dangerous' },
  { id: 'scam', label: 'Scam or misleading' },
  { id: 'inappropriate', label: 'Inappropriate content' },
  { id: 'spam', label: 'Spam' },
  { id: 'other', label: 'Something else' },
];

export type ModerationAction =
  | 'list' | 'dismiss' | 'takeDown' | 'putBack' | 'suspend' | 'letBack' | 'refunded';

export type ReportedThing = {
  targetType: 'event' | 'user' | 'message';
  targetId: string;
  title: string;
  detail: string;
  /** Who is responsible for it: the host, or the person themselves. */
  ownerUid: string | null;
  state: 'up' | 'removed' | 'suspended' | 'gone';
  reports: { reason: string; details: string; createdAt: number }[];
};

export type RefundOwed = {
  id: string;
  amount: number;
  who: string;
  eventTitle: string;
  why: string;
  stripeUrl: string | null;
};

export type ModerationQueue = {
  reported: ReportedThing[];
  refunds: RefundOwed[];
  /** Taken down, so it can be undone. */
  removed: { id: string; title: string }[];
  /** People stopped from posting, likewise. */
  suspended: { uid: string; name: string }[];
};
