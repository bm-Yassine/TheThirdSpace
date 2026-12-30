/**
 * How much one account can put out in a day, so that nobody can flood the feed
 * or everyone's messages.
 *
 * Held by the database, not by the app: firestore.rules refuses an activity or a
 * message that does not come with its count, and has these numbers too. The day
 * runs from the first one, so there is no midnight to wait for.
 */
export const DAILY = {
  activitiesToday: {
    most: 10,
    reached: 'That’s 10 activities in a day, which is the most one person can put up. Try again tomorrow.',
  },
  messagesToday: {
    most: 200,
    reached: 'That’s 200 messages in a day, which is the most one person can send. Try again tomorrow.',
  },
} as const;

export type DailyKind = keyof typeof DAILY;

export const DAY_MS = 86_400_000;

export class DailyLimitError extends Error {
  constructor(kind: DailyKind) {
    super(DAILY[kind].reached);
    this.name = 'DailyLimitError';
  }
}
