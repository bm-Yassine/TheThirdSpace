/**
 * Whether a conversation has something you have not seen.
 *
 * Each conversation records when each of its two people last had it open.
 * Your own messages never count, and a thread written before read times
 * existed is treated as unread only if the other person spoke last.
 */

export const millis = (value: any): number => {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.seconds === 'number') return value.seconds * 1000;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
};

export const isUnread = (
  conversation: {
    lastMessage?: string;
    lastMessageSenderId?: string | null;
    updatedAt?: any;
    readAt?: Record<string, any> | null;
  },
  uid: string
): boolean => {
  if (!uid || !conversation.lastMessage) return false;
  if (!conversation.lastMessageSenderId || conversation.lastMessageSenderId === uid) return false;
  return millis(conversation.updatedAt) > millis(conversation.readAt?.[uid]);
};
