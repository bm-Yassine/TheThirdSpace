import type { AttendeeStatus, AttendeeReason } from './types';

/**
 * The participation state machine, kept free of Firebase so it can be reasoned
 * about and tested on its own. `api/_participation.ts` applies these decisions
 * inside a transaction, on the server.
 */

/** Which denormalised counter on the event document each status feeds. */
export const COUNTER_FIELD: Partial<Record<AttendeeStatus, string>> = {
  confirmed: 'attendees',
  pending: 'pendingCount',
  waitlisted: 'waitlistCount',
};

/**
 * Maps historical status values onto the current vocabulary. Documents written
 * before the participants sub-collection used `'approved'` where we now use
 * `'confirmed'`.
 */
export const normalizeStatus = (value: unknown): AttendeeStatus => {
  if (value === 'approved') return 'confirmed';
  if (
    value === 'confirmed' ||
    value === 'pending' ||
    value === 'waitlisted' ||
    value === 'declined'
  ) {
    return value;
  }
  return 'pending';
};

/**
 * What a row counts as. Someone with only their payment left counts as nothing:
 * they have no place yet, and there is nothing for the host to answer.
 */
export const countedStatus = (
  row: { status?: unknown; reason?: unknown } | null | undefined
): AttendeeStatus | null => {
  if (!row) return null;
  const status = normalizeStatus(row.status);
  return status === 'pending' && row.reason === 'payment' ? null : status;
};

/**
 * Counter changes for a status transition, as plain numbers.
 * `from === null` is a first join; `to === null` is a removal.
 * `declined` deliberately feeds no counter.
 */
export const counterChanges = (
  from: AttendeeStatus | null,
  to: AttendeeStatus | null
): Record<string, number> => {
  const fromField = from ? COUNTER_FIELD[from] : undefined;
  const toField = to ? COUNTER_FIELD[to] : undefined;

  // A transition within the same counter (or between two uncounted states)
  // must not touch anything.
  if (fromField === toField) return {};

  const delta: Record<string, number> = {};
  if (fromField) delta[fromField] = -1;
  if (toField) delta[toField] = 1;
  return delta;
};

export type JoinContext = {
  /** Confirmed attendees already holding a place. */
  confirmedCount: number;
  /** 0 means unlimited. */
  maxAttendees: number;
  cost: number;
  requiresApproval: boolean;
  paymentCompleted: boolean;
};

/**
 * Decides which lane a joining user lands in.
 *
 * Nobody is ever asked to pay for a place they might not get: a full activity
 * waitlists, and a host who approves people decides first. Payment is the last
 * step, taken only once the place is there to be bought.
 */
export const decideJoinOutcome = (
  context: JoinContext
): { status: AttendeeStatus; reason: AttendeeReason } => {
  const isFull =
    context.maxAttendees > 0 && context.confirmedCount >= context.maxAttendees;
  if (isFull) return { status: 'waitlisted', reason: 'waitlist' };

  if (context.requiresApproval) return { status: 'pending', reason: 'approval' };

  const owesPayment = context.cost > 0 && !context.paymentCompleted;
  if (owesPayment) return { status: 'pending', reason: 'payment' };

  return { status: 'confirmed', reason: 'direct' };
};

/** What the host saying yes does: the place itself, or the chance to pay for it. */
export const decideApprovalOutcome = (context: {
  cost: number;
  paymentCompleted: boolean;
}): { status: AttendeeStatus; reason: AttendeeReason } =>
  context.cost > 0 && !context.paymentCompleted
    ? { status: 'pending', reason: 'payment' }
    : { status: 'confirmed', reason: 'direct' };

/**
 * Decides where a waitlisted user goes when a place frees up. Promotion does
 * not skip approval or payment — it only moves them out of the queue.
 */
export const decidePromotionOutcome = (context: {
  cost: number;
  paymentCompleted: boolean;
  requiresApproval: boolean;
}): { status: AttendeeStatus; reason: AttendeeReason } => {
  if (context.requiresApproval) return { status: 'pending', reason: 'approval' };
  const outcome = decideApprovalOutcome(context);
  return outcome.status === 'confirmed' ? { status: 'confirmed', reason: 'promoted' } : outcome;
};

/** True when someone has been let in and only their payment is missing. */
export const isAwaitingPayment = (participant: {
  status?: unknown;
  reason?: unknown;
  paymentStatus?: unknown;
}): boolean =>
  normalizeStatus(participant.status) === 'pending' &&
  participant.reason === 'payment' &&
  participant.paymentStatus !== 'completed';
