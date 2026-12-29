import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getAdminDb, requireUid, sendError } from './_lib';
import { notify, type Notice } from './_notify';
import { millis } from '../lib/unread';
import { Refusal } from './_participation';

/**
 * Tells someone they have a new message.
 *
 * Takes only the conversation. Who is told, who it is from and what it says
 * are read from what was actually sent, so this cannot be used to put
 * arbitrary words in front of a stranger.
 */
export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== 'POST') {
    return response.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const uid = await requireUid(request.headers.authorization);
    const { conversationId } = request.body || {};
    if (typeof conversationId !== 'string' || !conversationId || conversationId.includes('/')) {
      throw new Refusal('Which conversation?');
    }

    const db = getAdminDb();
    const snapshot = await db.collection('conversations').doc(conversationId).get();
    const conversation = snapshot.data() as any;
    const people: string[] = conversation?.participantIds || [];
    if (!people.includes(uid)) throw new Refusal('You’re not part of that conversation.', 403);
    if (conversation.lastMessageSenderId !== uid || !conversation.lastMessage) {
      return response.status(200).json({ told: false });
    }

    const other = people.find((id) => id !== uid)!;
    const blocked = await db.collection('users').doc(other).collection('blocked').doc(uid).get();
    // Not said aloud: someone who has been blocked is never told so.
    if (blocked.exists) return response.status(200).json({ told: true });

    // One email per silence: more follow only once they have opened it.
    const read = millis(conversation.readAt?.[other]);
    const emailed = millis(conversation.emailedAt?.[other]);
    const email = !emailed || emailed < read;
    if (email) await snapshot.ref.update({ [`emailedAt.${other}`]: new Date() });

    const text: string = conversation.lastMessage;
    const notice: Notice = {
      kind: 'new_message',
      context: {
        personName: conversation.participantProfiles?.[uid]?.displayName,
        // Enough to decide whether to open it, not the whole message.
        reason: text.length > 90 ? `${text.slice(0, 90)}…` : text,
      },
      route: '/chats',
      params: { conversationId },
    };
    await notify(db, other, notice, undefined, { email });
    return response.status(200).json({ told: true });
  } catch (error) {
    return sendError(response, error, 'notify-message');
  }
}
