/**
 * What each notification is and says.
 *
 * Free of React Native imports: the server writes notifications, the app shows
 * them, and the emails repeat them, so all three have to read this file.
 */

export type NotificationKind =
  | 'request_approved'
  | 'request_declined'
  | 'request_received'
  | 'payment_due'
  | 'waitlist_promoted'
  | 'event_cancelled'
  | 'event_reopened'
  | 'event_updated'
  | 'new_message'
  | 'event_reminder'
  | 'rating_ready';

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Where tapping it should go. */
  route?: string;
  params?: Record<string, string>;
  readAt?: any;
  createdAt?: any;
};

export type NotificationContext = {
  eventTitle?: string;
  personName?: string;
  reason?: string;
  price?: string;
};

export const describeNotification = (
  kind: NotificationKind,
  context: NotificationContext
): { title: string; body: string } => {
  const event = context.eventTitle || 'an activity';

  switch (kind) {
    case 'request_approved':
      return { title: 'You’re in', body: `The host said yes. See you at ${event}.` };
    case 'request_declined':
      return { title: 'Not this time', body: `The host couldn’t fit you into ${event}.` };
    case 'request_received':
      return {
        title: `${context.personName || 'Someone'} wants to come`,
        body: `They’re waiting for your answer on ${event}.`,
      };
    case 'payment_due':
      return {
        title: 'There’s a place for you',
        body: `Pay ${context.price || 'for it'} to confirm your place at ${event}.`,
      };
    case 'waitlist_promoted':
      return { title: 'A place opened up', body: `You’re off the waitlist for ${event}.` };
    case 'event_cancelled':
      return {
        title: `${event} is cancelled`,
        body: context.reason ? `The host wrote: ${context.reason}` : 'The host had to call it off.',
      };
    case 'event_reopened':
      return { title: `${event} is back on`, body: 'Your place is still yours.' };
    case 'event_updated':
      return { title: `${event} has changed`, body: 'Check the time and place before you go.' };
    case 'new_message':
      return {
        title: context.personName || 'New message',
        body: context.reason || 'Sent you a message.',
      };
    case 'event_reminder':
      return { title: `Today: ${event}`, body: context.reason || 'Everything you need is on its page.' };
    case 'rating_ready':
      return { title: 'How was it?', body: `Say something nice about the people at ${event}.` };
  }
};
