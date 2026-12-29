/**
 * In a browser there is no badge to set and no phone to register: the inbox
 * and the emails do that job. Kept apart so the native library, which does
 * nothing here, is not downloaded by everyone who opens the site.
 */
export type { AppNotification, NotificationKind } from './notificationCopy';

export const pushSupported = false;
export const registerForPush = async (): Promise<string | null> => null;
export const setBadgeCount = async (_count: number): Promise<void> => {};
