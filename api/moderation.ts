import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getAdminDb, moderators, requireUser, sendError } from './_lib';
import { closeReports, letBack, loadQueue, putBack, suspend, takeDown } from './_moderation';
import { Refusal, markRefunded } from './_participation';

/**
 * The moderation page's server half.
 *
 * Open only to the addresses in MODERATOR_EMAILS (comma separated), and only
 * once confirmed: anyone can sign up with an address that is not theirs, but
 * they cannot confirm it. With the variable unset, nobody gets in.
 */
const isModerator = (user: { email?: string; email_verified?: boolean }) =>
  !!user.email &&
  user.email_verified === true &&
  moderators().includes(user.email.toLowerCase());

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await requireUser(request.headers.authorization);
    if (!isModerator(user)) throw new Refusal('This page is only for moderators.', 403);

    const { action, id } = request.body || {};
    const db = getAdminDb();
    if (action !== 'list' && (typeof id !== 'string' || !id || /[/\s]/.test(id))) throw new Refusal('Which one?');

    switch (action) {
      case 'list':
        break;
      case 'dismiss':
        await closeReports(db, id, 'dismissed');
        break;
      case 'takeDown':
        await takeDown(db, id);
        break;
      case 'putBack':
        await putBack(db, id);
        break;
      case 'suspend':
        if (id === user.uid) throw new Refusal('That’s you.');
        await suspend(db, id);
        break;
      case 'letBack':
        await letBack(db, id);
        break;
      case 'refunded':
        await markRefunded(db, id);
        break;
      default:
        throw new Refusal('Unknown action');
    }
    // Always the list as it now stands, so the page never has to guess.
    return response.status(200).json(await loadQueue(db));
  } catch (error) {
    return sendError(response, error, 'moderation');
  }
}
