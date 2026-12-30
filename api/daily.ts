import { timingSafeEqual } from 'node:crypto';

import type { VercelRequest, VercelResponse } from '@vercel/node';

import { askForRatings, moderatorNote, passOn, remind, weeklyPicks } from './_daily';
import { forgetDistances } from './_cleanup';
import { addressOf, emailIsSetUp, sendEmails, type Email } from './_email';
import { getAdminDb, moderators } from './_lib';
import { findTrends } from './_trends';

/**
 * Runs once a day, set off by Vercel (see "crons" in vercel.json), which signs
 * its request with CRON_SECRET. Nobody else can.
 */
const isVercel = (authorization?: string) => {
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET}`);
  const given = Buffer.from(authorization ?? '');
  return !!process.env.CRON_SECRET && expected.length === given.length && timingSafeEqual(expected, given);
};

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (!isVercel(request.headers.authorization)) return response.status(401).json({ error: 'Not allowed' });

  const db = getAdminDb();
  const now = new Date();
  const outbox: Email[] = [];
  const done: Record<string, unknown> = {};

  // One part failing must not cost people the others.
  const part = async (name: string, run: () => Promise<unknown>) => {
    try {
      done[name] = await run();
    } catch (error) {
      console.error(`Daily job, ${name}:`, error);
      done[name] = 'failed';
    }
  };
  const collect = async (emails: Promise<Email[]>) => {
    const found = await emails;
    outbox.push(...found);
    return found.length;
  };

  // First, so that whoever gets a place today is reminded of it too.
  await part('places', () => passOn(db, now));
  await part('reminders', () => remind(db, now, outbox));
  await part('ratings', () => askForRatings(db, now, outbox));
  await part('moderation', () => collect(moderatorNote(db, moderators())));
  // Before the weekly ideas, which use them.
  await part('trends', () => findTrends(db, now));
  if (emailIsSetUp()) await part('weekly', () => collect(weeklyPicks(db, now, addressOf)));
  await part('emailed', () => sendEmails(outbox));
  await part('distances', () => forgetDistances(db, now));

  // Counts only: this is how to see from Vercel's log that it ran.
  console.log('Daily job:', JSON.stringify(done));

  const failed = Object.values(done).includes('failed');
  return response.status(failed ? 500 : 200).json(done);
}
