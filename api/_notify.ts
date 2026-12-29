import type { Firestore } from 'firebase-admin/firestore';

import {
  describeNotification,
  type NotificationContext,
  type NotificationKind,
} from '../lib/notificationCopy';

/**
 * Tells someone that something happened.
 *
 * Only the server does this. Inboxes used to be writable by any signed-in
 * account so that the person whose action caused a notification could write it,
 * which also let anyone put any text in front of anyone.
 *
 * Never throws: failing to mention something must not undo it.
 */

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

export type Notice = {
  kind: NotificationKind;
  context: NotificationContext;
  route: string;
  params?: Record<string, string>;
};

export const notify = async (db: Firestore, uid: string, notice: Notice): Promise<void> => {
  const { title, body } = describeNotification(notice.kind, notice.context);
  const inbox = db.collection('users').doc(uid).collection('notifications');

  try {
    const ref = inbox.doc();
    await ref.set({
      id: ref.id,
      kind: notice.kind,
      title: title.slice(0, 120),
      body: body.slice(0, 300),
      route: notice.route,
      params: notice.params ?? null,
      readAt: null,
      createdAt: new Date(),
    });
  } catch (error) {
    console.error(`Could not record a notification for ${uid}:`, error);
  }

  await push(db, uid, { title, body, data: { route: notice.route, ...notice.params } }).catch(
    (error) => console.error(`Could not push to ${uid}:`, error)
  );
};

/**
 * The phone's own notification, for native builds. There is nothing to send to
 * on the web, where the inbox and email do the job.
 */
const push = async (
  db: Firestore,
  uid: string,
  message: { title: string; body: string; data: Record<string, unknown> }
): Promise<void> => {
  const stored = await db.collection('users').doc(uid).collection('pushTokens').get();
  const devices = stored.docs
    .map((doc) => ({ ref: doc.ref, token: doc.data().token }))
    .filter(({ token }) => typeof token === 'string' && token.startsWith('ExponentPushToken'));
  if (!devices.length) return;

  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(devices.map(({ token }) => ({ to: token, sound: 'default', ...message }))),
    signal: AbortSignal.timeout(8000),
  });

  // Forget devices Expo says are gone, or they fail forever.
  const tickets: any[] = (await response.json().catch(() => null))?.data ?? [];
  await Promise.all(
    tickets.map((ticket, index) =>
      ticket?.details?.error === 'DeviceNotRegistered' ? devices[index].ref.delete() : undefined
    )
  );
};
