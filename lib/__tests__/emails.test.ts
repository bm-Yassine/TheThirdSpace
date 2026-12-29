import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { askForRatings, moderatorNote, remind, weeklyPicks } from '../../api/_daily';
import { isRealUnsubscribe, unsubscribeUrl, type Email } from '../../api/_email';
import { renderEmail } from '../emailContent';
import { fakeFirestore } from './helpers/fakeFirestore';

process.env.CRON_SECRET = 'a test secret';

/** Thursday 14 January 2027, 08:10 in Paris. */
const THURSDAY = new Date('2027-01-14T07:10:00Z');
const at = (iso: string, more = {}) => ({ title: iso, createdBy: 'host', status: 'active', startsAt: `${iso}:00.000Z`, durationMinutes: 120, cost: 0, attendees: 1, maxAttendees: 0, type: 'Music', ...more });
const place = { status: 'confirmed' };

describe('the morning job', () => {
  const world = () =>
    fakeFirestore({
      'events/tonight': at('2027-01-14T18:00'),
      'events/tonight/participants/ana': place,
      'events/tonight/participants/ben': { status: 'waitlisted' },
      'events/dawn': at('2027-01-15T06:00'),
      'events/dawn/participants/ana': place,
      'events/later': at('2027-01-15T19:00'),
      'events/later/participants/ana': place,
      'events/off': at('2027-01-14T19:00', { status: 'cancelled' }),
      'events/off/participants/ana': place,
      'events/lastnight': at('2027-01-13T19:00'),
      'events/lastnight/participants/ana': place,
      'events/lastnight/participants/ben': place,
      'events/empty': at('2027-01-13T18:00', { createdBy: 'lonely' }),
      'users/ben/ratedEvents/lastnight': { at: 1 },
    });
  const titles = (db: any, uid: string) => db.list(`users/${uid}/notifications/`).map((n: any) => n.title);

  it('reminds people about today and early tomorrow, once', async () => {
    const db = world();
    await remind(db as any, THURSDAY, []);
    await remind(db as any, THURSDAY, []);
    assert.deepEqual(titles(db, 'ana'), ['Today: 2027-01-14T18:00', 'Tomorrow: 2027-01-15T06:00']);
    assert.equal(titles(db, 'host').length, 2);
    assert.deepEqual(titles(db, 'ben'), []);
    assert.match(db.list('users/ana/notifications/')[0].body, /19:00/, 'in Paris time');
  });

  it('asks how it was, unless they said already or nobody came', async () => {
    const db = world();
    assert.equal(await askForRatings(db as any, THURSDAY, []), 2);
    assert.deepEqual([titles(db, 'ana'), titles(db, 'ben'), titles(db, 'lonely')], [['How was it?'], [], []]);
  });

  it('writes to moderators only while something is waiting', async () => {
    const db = fakeFirestore({ 'reports/1': { status: 'open' }, 'reports/2': { status: 'dismissed' }, 'payments/1': { status: 'refund_due' } });
    assert.equal((await moderatorNote(db as any, ['m@example.com']))[0].content.title, 'Waiting for you: 1 report and 1 refund');
    assert.deepEqual(await moderatorNote(fakeFirestore() as any, ['m@example.com']), []);
  });
});

describe('the Thursday email', () => {
  const world = () =>
    fakeFirestore({
      'events/mine': at('2027-01-16T18:00', { createdBy: 'ana' }),
      'events/going': at('2027-01-16T18:00'),
      'events/full': at('2027-01-16T18:00', { maxAttendees: 1 }),
      'events/blocked': at('2027-01-16T18:00', { createdBy: 'creep' }),
      'events/monday': at('2027-01-18T18:00'),
      'events/good': at('2027-01-16T18:00', { title: 'Good one' }),
      'users/ana': { interests: ['Music'] },
      'users/ana/private/settings': { email: { weekly: true } },
      'users/ana/commitments/going': place,
      'users/ana/blocked/creep': {},
      'users/ben': {},
      'users/ben/private/settings': { email: { weekly: false } },
    });
  const address = async (uid: string) => `${uid}@example.com`;

  it('goes to those who asked, once, with only what they could still go to', async () => {
    const db = world();
    const emails = await weeklyPicks(db as any, THURSDAY, address);
    assert.deepEqual(emails.map((email) => [email.to, email.content.title]), [['ana@example.com', 'One for your weekend']]);
    assert.deepEqual(emails[0].content.cards!.map((card) => card.title), ['Good one']);
    assert.deepEqual(await weeklyPicks(db as any, THURSDAY, address), []);
  });

  it('stays quiet on other days and for unconfirmed addresses', async () => {
    assert.deepEqual(await weeklyPicks(world() as any, new Date('2027-01-15T07:10:00Z'), address), []);
    assert.deepEqual(await weeklyPicks(world() as any, THURSDAY, async () => null), []);
  });
});

describe('an email', () => {
  it('shows what strangers typed as text, never as markup', () => {
    const { html, subject } = renderEmail({
      title: '<script>x</script>\r\nBcc: all@example.com',
      cards: [{ title: '<img onerror=1>', line: '"', url: 'javascript:alert(1)', imageUrl: 'https://a.b/"onload="x' }],
      why: 'Because.',
    });
    assert.ok(!html.includes('<script>') && !html.includes('<img onerror') && !html.includes('javascript:') && !html.includes('"onload'));
    assert.ok(!/[\r\n]/.test(subject));
  });

  it('can be stopped only with the link that was sent to you', () => {
    const query = new URL(unsubscribeUrl('ana', 'weekly')).searchParams;
    const token = query.get('t')!;
    assert.ok(isRealUnsubscribe('ana', 'weekly', token));
    assert.ok(!isRealUnsubscribe('ben', 'weekly', token));
    assert.ok(!isRealUnsubscribe('ana', 'reminders', token));
    assert.ok(!isRealUnsubscribe('ana', 'weekly', ''));
  });

  it('goes nowhere until the sender is set up', async () => {
    const { sendEmails } = await import('../../api/_email');
    assert.equal(await sendEmails([{ to: 'a@example.com', content: { title: 'Hi', why: '' } } as Email]), 0);
  });
});
