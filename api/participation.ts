import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getAdminDb, requireUid, sendError } from './_lib';
import { block, blockedBy } from './_blocking';
import { Refusal, announceChange, decide, join, leave, refill, setCancelled } from './_participation';

/**
 * The one door for joining, leaving, and everything a host decides, which
 * includes who they never want to see there.
 * See ./_participation for why none of it is done in the browser.
 */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const uid = await requireUid(request.headers.authorization);
    const { action, eventId, participantUid, reason } = request.body || {};
    const db = getAdminDb();

    // Between two people rather than about an activity.
    if (action === 'block') {
      if (!isId(participantUid)) throw new Refusal('Which person?');
      await block(db, uid, participantUid);
      return response.status(200).json({ blocked: true });
    }
    if (action === 'hidden') return response.status(200).json({ hosts: await blockedBy(db, uid) });

    if (!isId(eventId)) throw new Refusal('Which activity?');

    switch (action) {
      case 'join':
        return response.status(200).json(await join(db, eventId, uid));
      case 'leave':
        await leave(db, eventId, uid);
        return response.status(200).json({ left: true });
      case 'approve':
      case 'decline':
        if (!isId(participantUid)) throw new Refusal('Which person?');
        return response.status(200).json(await decide(db, eventId, uid, participantUid, action));
      case 'refill':
        return response.status(200).json({ promoted: await refill(db, eventId, uid) });
      case 'announce':
        return response.status(200).json({ notified: await announceChange(db, eventId, uid) });
      case 'cancel':
      case 'reopen':
        return response
          .status(200)
          .json(
            await setCancelled(db, eventId, uid, action === 'cancel', typeof reason === 'string' ? reason : '')
          );
      default:
        throw new Refusal('Unknown action');
    }
  } catch (error) {
    return sendError(response, error, 'participation');
  }
}

/** Firestore ids: anything with a slash would address a different document. */
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 128 && !/[/\s]/.test(value);
