import { createHmac, timingSafeEqual } from 'node:crypto';

import { renderEmail, type EmailContent } from '../lib/emailContent';
import { PRODUCTION_ORIGIN } from '../lib/trustedOrigin';

/**
 * Sending email, through Resend.
 *
 * Does nothing until RESEND_API_KEY and CRON_SECRET are set, so everything else works before
 * the account exists.
 */

export const SITE = PRODUCTION_ORIGIN;
const FROM = process.env.EMAIL_FROM || 'The Third Space <hello@thethirdspaceapp.com>';
const MOST_AT_ONCE = 100;

export type EmailKind = 'reminders' | 'weekly';
export type Email = { to: string; content: EmailContent };

/** Both, because without the second the link to stop them would not work. */
export const emailIsSetUp = () => !!process.env.RESEND_API_KEY && !!process.env.CRON_SECRET;

/** Sends any number. Never throws: a lost email must not undo what it was about. */
export const sendEmails = async (emails: Email[]): Promise<number> => {
  if (!emailIsSetUp()) return 0;
  let sent = 0;
  for (let from = 0; from < emails.length; from += MOST_AT_ONCE) {
    const batch = emails.slice(from, from + MOST_AT_ONCE).map(({ to, content }) => ({
      from: FROM,
      to: [to],
      ...renderEmail(content),
      ...(content.unsubscribeUrl && {
        headers: {
          'List-Unsubscribe': `<${content.unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    }));
    try {
      const response = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          'User-Agent': 'thethirdspace/1.0',
        },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) sent += batch.length;
      else console.error('Emails refused:', response.status, (await response.text()).slice(0, 300));
    } catch (error) {
      console.error('Emails not sent:', error);
    }
  }
  return sent;
};

/** Where someone can be written to: only an address they have confirmed. */
export const addressOf = async (uid: string): Promise<string | null> => {
  const { getAuth } = await import('firebase-admin/auth');
  const user = await getAuth().getUser(uid).catch(() => null);
  return user?.email && user.emailVerified && !user.disabled ? user.email : null;
};

// --- stopping them, from a link, without signing in

const sign = (uid: string, kind: EmailKind) =>
  createHmac('sha256', process.env.CRON_SECRET || '').update(`stop:${kind}:${uid}`).digest('hex').slice(0, 32);

export const unsubscribeUrl = (uid: string, kind: EmailKind): string =>
  `${SITE}/api/emails?${new URLSearchParams({ u: uid, k: kind, t: sign(uid, kind) })}`;

export const isRealUnsubscribe = (uid: string, kind: EmailKind, token: string): boolean => {
  if (!process.env.CRON_SECRET) return false;
  const expected = Buffer.from(sign(uid, kind));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
};
