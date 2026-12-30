import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';

import { disableNetwork, enableNetwork } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getAuth } from 'firebase-admin/auth';

import {
  API_PORT, PASSWORD, as, auth, authService, callApi, dataService, db, emailOf, getAdminDb, inHours,
  openConfirmationLink, plan, signUp, storage, uids, wipe,
} from './client';
import { startServer } from './server';
import { payFor, sessions, startStripe, tellTheApp } from './stripe';

/**
 * Every journey through the app, start to finish, as the people making it.
 * Each step is a call the screens make.
 */

const SITE = `http://127.0.0.1:${API_PORT}`;
/** Emails that would have been sent, caught on their way out. */
const mail: { to: string[]; subject: string; html: string }[] = [];
const mailTo = (name: string) => mail.filter((message) => message.to[0] === emailOf(name));

let server: Server;
const realFetch = globalThis.fetch;

before(async () => {
  await wipe();
  server = await startServer(API_PORT);
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (url.startsWith('https://api.resend.com/')) {
      mail.push(...JSON.parse(init.body));
      return new Response('{}', { status: 200 });
    }
    if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error(`A test tried to reach ${url}`);
    return realFetch(input, init);
  }) as typeof fetch;
  process.env.RESEND_API_KEY = 'local-only';
});
after(() => {
  globalThis.fetch = realFetch;
  server.close();
});

const eventRow = async (id: string) => (await getAdminDb().collection('events').doc(id).get()).data() as any;
const counts = async (id: string) => {
  const { attendees, pendingCount, waitlistCount } = await eventRow(id);
  return { in: attendees, asked: pendingCount, waiting: waitlistCount };
};
const notices = async (name: string) =>
  (await getAdminDb().collection('users').doc(uids[name]).collection('notifications').get()).docs.map(
    (doc) => (doc.data() as any).kind as string
  );
/** So that a host who has put up ten things can put up more. */
const anotherDay = (name: string) =>
  getAdminDb().doc(`users/${uids[name]}/private/activitiesToday`).delete();
/** Time passes: the activity is over. */
const finish = (id: string) =>
  getAdminDb().collection('events').doc(id).update({ startsAt: inHours(-5), endsAt: inHours(-3) });
const refused = (promise: Promise<unknown>, words?: RegExp) =>
  assert.rejects(promise, (error: any) => (words ? words.test(error.message) : true));

describe('an account', () => {
  it('signs up, gets a profile without the address in it, and a confirmation email', async () => {
    const uid = await signUp('Hana', { confirmed: false });
    const profile = await dataService.getUserProfile(uid);
    assert.equal(profile?.displayName, 'Hana');
    assert.equal('email' in profile!, false);
  });

  it('saves what onboarding asks', async () => {
    await dataService.updateUserProfile(uids.Hana, { interests: ['Cooking'], bio: 'Cooks for strangers.' });
    assert.deepEqual((await dataService.getUserProfile(uids.Hana))?.interests, ['Cooking']);
  });

  it('cannot host before confirming its address', async () => {
    await refused(dataService.createEvent(plan('Too soon')), /permission/i);
  });

  it('can host straight after confirming, on a page opened from the link', async () => {
    await openConfirmationLink('Hana');
    // Opening the app again reads the account afresh, but keeps the old proof.
    await authService.refreshUser();
    assert.equal(auth.currentUser?.emailVerified, true);
    const { ensureConfirmedEmail } = require('../lib/confirmEmail') as typeof import('../lib/confirmEmail');
    assert.equal(await ensureConfirmedEmail('host'), true);
    assert.ok(await dataService.createEvent(plan('First try')));
  });

  it('is refused with a wrong password', async () => {
    await refused(authService.signIn(emailOf('Hana'), 'wrong'));
    await as('Hana');
  });
});

describe('an activity', () => {
  let supper = '';
  before(async () => {
    for (const name of ['Ali', 'Bea', 'Cleo', 'Dov']) await signUp(name);
    await as('Hana');
    supper = await dataService.createEvent(plan('Supper club', { maxAttendees: 2 }));
  });

  it('shows up for someone with no account', async () => {
    await as(null);
    const found = (await dataService.getUpcomingEvents()) as any[];
    assert.ok(found.some((event) => event.id === supper));
    assert.equal(((await dataService.getEvent(supper)) as any).title, 'Supper club');
  });

  it('is on its host’s own list', async () => {
    await as('Hana');
    assert.ok(((await dataService.getCurrentUserCreatedEvents()) as any[]).some((event) => event.id === supper));
  });

  it('says which part of town to everyone, and the address only to whoever has a place', async () => {
    const shown = JSON.stringify(await dataService.getEvent(supper));
    assert.match(shown, /"location":"Quartier Saint-Ambroise, 75011 Paris"/);
    assert.match(shown, /"latitude":48.87,"longitude":2.38/);
    assert.doesNotMatch(shown, /Perchoir|Crespin|48\.866/);
    assert.equal((await dataService.getPlace(supper))?.location, 'Le Perchoir');
    await as('Dov');
    assert.equal(await dataService.getPlace(supper), null);
    await as(null);
    assert.equal(await dataService.getPlace(supper), null);
    assert.doesNotMatch(await (await realFetch(`${SITE}/e/${supper}`)).text(), /Perchoir|Crespin/);
  });

  it('can be saved and unsaved', async () => {
    await as('Ali');
    await dataService.addToFavorites(supper);
    assert.deepEqual(await dataService.getUserFavorites(), [supper]);
    await dataService.removeFromFavorites(supper);
    assert.equal(await dataService.isFavorite(supper), false);
  });

  it('takes people until it is full, then starts a waitlist', async () => {
    const outcomes = [];
    for (const name of ['Ali', 'Bea', 'Cleo', 'Dov']) {
      await as(name);
      outcomes.push((await dataService.joinEvent(supper)).status);
    }
    assert.deepEqual(outcomes, ['confirmed', 'confirmed', 'waitlisted', 'waitlisted']);
    assert.deepEqual(await counts(supper), { in: 2, asked: 0, waiting: 2 });
    // In, so may know where; waiting, so may not.
    await as('Bea');
    assert.match((await dataService.getPlace(supper))!.address!, /^14 Rue Crespin/);
    await as('Dov');
    assert.equal(await dataService.getPlace(supper), null);
  });

  it('changes nothing when someone presses join twice', async () => {
    await as('Ali');
    assert.equal((await dataService.joinEvent(supper)).status, 'confirmed');
    assert.deepEqual(await counts(supper), { in: 2, asked: 0, waiting: 2 });
  });

  it('gives a freed place to whoever waited longest, and tells them', async () => {
    await as('Ali');
    await dataService.leaveEvent(supper);
    await as('Cleo');
    assert.equal((await dataService.getUserCommitment(supper))?.status, 'confirmed');
    assert.ok((await notices('Cleo')).includes('waitlist_promoted'));
    assert.equal(mailTo('Cleo').length, 1);
    assert.deepEqual(await counts(supper), { in: 2, asked: 0, waiting: 1 });
  });

  it('lets the next person in when the host adds a place', async () => {
    await as('Hana');
    await dataService.updateEvent(supper, { maxAttendees: 3 });
    assert.deepEqual(await counts(supper), { in: 3, asked: 0, waiting: 0 });
  });

  it('tells everyone when it moves, once, and nobody when only the words change', async () => {
    const before = (await notices('Bea')).length;
    await dataService.updateEvent(supper, { description: 'Better words.' });
    assert.equal((await notices('Bea')).length, before);
    const moved = { place: { location: 'Another café', area: 'Quartier Saint-Ambroise, 75011 Paris' } };
    await dataService.updateEvent(supper, { ...moved, startsAt: inHours(50) });
    await dataService.updateEvent(supper, moved);
    assert.equal((await notices('Bea')).filter((kind) => kind === 'event_updated').length, 1);
    assert.match(mailTo('Bea').at(-1)!.html, /Another café/);
  });

  it('empties a field the host cleared', async () => {
    await dataService.updateEvent(supper, { music: { title: 'Song', uri: 'https://example.test/a.mp3' } });
    await dataService.updateEvent(supper, { music: undefined });
    assert.equal('music' in (await eventRow(supper)), false);
  });

  it('can be called off and put back on, with everyone’s place intact', async () => {
    await dataService.cancelEvent(supper, 'The oven died');
    await as('Bea');
    assert.equal((await dataService.getUserCommitment(supper))?.status, 'declined');
    await refused(dataService.joinEvent(supper), /cancelled/);
    await as('Hana');
    await dataService.reopenEvent(supper);
    await as('Bea');
    assert.equal((await dataService.getUserCommitment(supper))?.status, 'confirmed');
  });

  it('previews as itself when its link is shared', async () => {
    const page = await (await realFetch(`${SITE}/e/${supper}`)).text();
    assert.match(page, /og:title" content="Supper club/);
  });
});

describe('an activity where the host chooses', () => {
  let dinner = '';
  before(async () => {
    await as('Hana');
    dinner = await dataService.createEvent(plan('Small dinner', { requiresApproval: true }));
  });

  it('keeps people waiting for an answer, and tells the host', async () => {
    for (const name of ['Ali', 'Bea']) {
      await as(name);
      assert.deepEqual(await dataService.joinEvent(dinner), { status: 'pending', reason: 'approval' });
    }
    assert.deepEqual(await counts(dinner), { in: 0, asked: 2, waiting: 0 });
    assert.ok((await notices('Hana')).includes('request_received'));
  });

  it('passes on the answers', async () => {
    await as('Hana');
    assert.equal((await dataService.getEventParticipants(dinner)).length, 2);
    await dataService.approveParticipant(dinner, uids.Ali);
    await dataService.declineParticipant(dinner, uids.Bea);
    assert.deepEqual(await counts(dinner), { in: 1, asked: 0, waiting: 0 });
    assert.ok((await notices('Ali')).includes('request_approved'));
    assert.ok((await notices('Bea')).includes('request_declined'));
  });

  it('only listens to its own host', async () => {
    await as('Bea');
    await refused(dataService.approveParticipant(dinner, uids.Bea), /Only the host/);
    await refused(dataService.cancelEvent(dinner), /Only the host/);
  });
});

describe('a conversation', () => {
  let thread = '';

  it('starts, arrives, and shows as unread until opened', async () => {
    await as('Ali');
    thread = await dataService.getOrCreateConversation(uids.Hana);
    await dataService.sendMessage(thread, 'Can I bring wine?');
    await as('Hana');
    const [first] = await dataService.getUserConversations();
    assert.equal(first.otherUserName, 'Ali');
    assert.equal(first.unread, true);
    assert.equal((await dataService.getConversationMessages(thread))[0].text, 'Can I bring wine?');
    await dataService.markConversationRead(thread);
    assert.equal((await dataService.getUserConversations())[0].unread, false);
  });

  it('is the same thread from the other side', async () => {
    assert.equal(await dataService.getOrCreateConversation(uids.Ali), thread);
    await dataService.sendMessage(thread, 'Please do.');
  });

  it('delivers messages live', async () => {
    const seen = await new Promise<string[]>((resolve, reject) => {
      const stop = dataService.subscribeToConversationMessages(
        thread,
        (messages) => {
          if (messages.length < 3) return;
          stop();
          resolve(messages.map((message) => message.text));
        },
        reject
      );
      dataService.sendMessage(thread, 'Red, if you can.').catch(reject);
    });
    assert.deepEqual(seen, ['Can I bring wine?', 'Please do.', 'Red, if you can.']);
  });

  it('emails once per silence, not once per message', async () => {
    const before = mailTo('Ali').length;
    await callApi('/notify-message', { conversationId: thread });
    await callApi('/notify-message', { conversationId: thread });
    assert.ok(mailTo('Ali').length - before <= 1);
  });
});

describe('afterwards', () => {
  let walk = '';
  before(async () => {
    await as('Hana');
    walk = await dataService.createEvent(plan('Sunday walk'));
    for (const name of ['Ali', 'Bea']) {
      await as(name);
      await dataService.joinEvent(walk);
    }
    await finish(walk);
  });

  it('asks both sides to rate', async () => {
    await as('Ali');
    assert.ok((await dataService.getEventsAwaitingRating()).some(({ event }) => event.id === walk));
    await as('Hana');
    assert.ok((await dataService.getEventsAwaitingRating()).some(({ event, role }) => event.id === walk && role === 'organizer'));
  });

  it('takes ratings in both directions, and stops asking', async () => {
    await as('Ali');
    await dataService.submitRatings(walk, [
      { rateeUid: uids.Hana, rateeRole: 'organizer', qualityId: 'welcoming', qualityLabel: 'Very welcoming', stars: 5 },
    ]);
    assert.equal(await dataService.hasRatedEvent(walk), true);
    await as('Hana');
    await dataService.submitRatings(walk, [
      { rateeUid: uids.Ali, rateeRole: 'attendee', qualityId: 'engaged', qualityLabel: 'Really there', stars: 4 },
    ]);
    assert.deepEqual(await dataService.getReputation(uids.Hana), {
      ratingCount: 1, averageStars: 5, qualityCounts: { 'Very welcoming': 1 },
    });
    assert.equal((await dataService.getReputation(uids.Ali)).averageStars, 4);
  });

  it('goes into everyone’s history, for others to see', async () => {
    await as('Cleo');
    assert.deepEqual(((await dataService.getAttendedEvents(uids.Ali)) as any[]).map((event) => event.id), [walk]);
  });
});

describe('uploads', () => {
  const picture = new Blob([new Uint8Array(200)], { type: 'image/jpeg' });

  it('accepts a photo in your own folder and shows it to anyone', async () => {
    await as('Hana');
    const at = ref(storage, `events/${uids.Hana}/a.jpg`);
    await uploadBytes(at, picture);
    assert.equal((await realFetch(await getDownloadURL(at))).status, 200);
    await uploadBytes(ref(storage, `avatars/${uids.Hana}/a.jpg`), picture);
    await uploadBytes(ref(storage, `audio/${uids.Hana}/a.mp3`), new Blob(['a'], { type: 'audio/mpeg' }));
  });

  it('refuses someone else’s folder, other kinds of file, and strangers', async () => {
    await refused(uploadBytes(ref(storage, `events/${uids.Ali}/a.jpg`), picture));
    await refused(uploadBytes(ref(storage, `events/${uids.Hana}/a.html`), new Blob(['<b>'], { type: 'text/html' })));
    await refused(uploadBytes(ref(storage, `avatars/${uids.Hana}/big.jpg`), new Blob([new Uint8Array(6 * 1024 * 1024)], { type: 'image/jpeg' })));
    await as(null);
    await refused(uploadBytes(ref(storage, `events/${uids.Hana}/b.jpg`), picture));
  });
});

describe('moderation', () => {
  let bad = '';
  before(async () => {
    await signUp('Mod');
    await signUp('Rude');
    bad = await dataService.createEvent(plan('Bad idea'));
    await as('Bea');
    await dataService.joinEvent(bad);
    await dataService.reportContent({ targetType: 'event', targetId: bad, reason: 'Unsafe' });
    await dataService.reportContent({ targetType: 'user', targetId: uids.Rude, reason: 'Harassment' });
  });

  it('is closed to everyone else', async () => {
    await refused(dataService.moderate('list'), /only for moderators/);
  });

  it('shows what was reported, takes it down, and puts it back', async () => {
    await as('Mod');
    assert.equal((await dataService.moderate('list')).reported.length, 2);
    const queue = await dataService.moderate('takeDown', bad);
    assert.equal(queue.reported.length, 1);
    assert.equal((await eventRow(bad)).status, 'removed');
    assert.ok((await notices('Bea')).includes('event_removed'));
    await dataService.moderate('putBack', bad);
    assert.equal((await eventRow(bad)).status, 'active');
  });

  it('stops a suspended account from hosting, joining and writing, until let back', async () => {
    await as('Rude');
    const thread = await dataService.getOrCreateConversation(uids.Bea);
    await as('Mod');
    await dataService.moderate('suspend', uids.Rude);
    await as('Hana');
    const open = await dataService.createEvent(plan('Open to all'));
    await as('Rude');
    await refused(dataService.createEvent(plan('Again')), /permission/i);
    await refused(dataService.joinEvent(open), /can’t join/);
    await refused(dataService.sendMessage(thread, 'Hello'), /permission/i);
    await as('Mod');
    await dataService.moderate('letBack', uids.Rude);
    await as('Rude');
    assert.equal((await dataService.joinEvent(open)).status, 'confirmed');
  });
});

describe('blocking', () => {
  let brunch = '';
  before(async () => {
    await signUp('Pest');
    await signUp('Iris');
    brunch = await dataService.createEvent(plan('Brunch', { maxAttendees: 1 }));
    await as('Pest');
    await dataService.joinEvent(brunch);
    await as('Cleo');
    await dataService.joinEvent(brunch);
  });

  it('takes back the place they had, and gives it to the next person', async () => {
    await as('Iris');
    await dataService.blockUser(uids.Pest);
    assert.deepEqual(await dataService.getBlockedUserIds(), [uids.Pest]);
    await as('Cleo');
    assert.equal((await dataService.getUserCommitment(brunch))?.status, 'confirmed');
    await as('Pest');
    assert.equal((await dataService.getUserCommitment(brunch))?.status, 'declined');
    assert.equal(await dataService.getPlace(brunch), null);
  });

  it('keeps them out, and leaves what that host puts on out of their feed', async () => {
    await refused(dataService.joinEvent(brunch), /can’t join this one/);
    assert.deepEqual(await dataService.getHiddenHosts(), [uids.Iris]);
    const { preloadEventFeed, setHiddenHosts } = require('../lib/eventFeed') as typeof import('../lib/eventFeed');
    const titles = async () => (await preloadEventFeed({ force: true })).map((event) => event.title);
    assert.ok((await titles()).includes('Brunch'));
    setHiddenHosts(await dataService.getHiddenHosts());
    assert.equal((await titles()).includes('Brunch'), false);
    setHiddenHosts([]);
  });

  it('never says so', async () => {
    const said = (await getAdminDb().collection('users').doc(uids.Pest).collection('notifications').get()).docs;
    assert.doesNotMatch(JSON.stringify(said.map((doc) => doc.data())) + JSON.stringify(mailTo('Pest')), /blocked/i);
  });

  it('can be looked up, by name, and only by whoever did it', async () => {
    await as('Iris');
    assert.deepEqual(await dataService.getBlockedPeople(), [{ uid: uids.Pest, name: 'Pest', photoURL: null }]);
    await as('Pest');
    assert.deepEqual(await dataService.getBlockedPeople(), []);
  });

  it('ends when it is lifted', async () => {
    await as('Iris');
    await dataService.unblockUser(uids.Pest);
    await as('Pest');
    assert.deepEqual(await dataService.getHiddenHosts(), []);
    assert.equal((await dataService.joinEvent(brunch)).status, 'waitlisted');
  });
});

describe('the number of places', () => {
  it('can be lifted with a 0, which lets in everyone who was waiting', async () => {
    await as('Hana');
    const quiz = await dataService.createEvent(plan('Quiz', { maxAttendees: 1 }));
    for (const name of ['Bea', 'Cleo', 'Dov']) {
      await as(name);
      await dataService.joinEvent(quiz);
    }
    assert.deepEqual(await counts(quiz), { in: 1, asked: 0, waiting: 2 });
    await as('Hana');
    await dataService.updateEvent(quiz, { maxAttendees: 0 });
    assert.deepEqual(await counts(quiz), { in: 3, asked: 0, waiting: 0 });
  });
});

describe('money', () => {
  const WEBHOOK = `${SITE}/api/stripe-webhook`;
  let stripe: Server;
  before(async () => {
    await anotherDay('Hana');
    stripe = await startStripe(WEBHOOK);
  });
  after(() => stripe.close());

  /** Presses Pay in the app. Answers with Stripe's own page. */
  const checkout = async (eventId: string) => {
    const { url, sessionId } = await callApi('/create-checkout-session', { eventId, returnUrl: 'http://localhost:5055' });
    return { url: url as string, session: sessions.get(sessionId)! };
  };
  const listed = async (eventId: string) =>
    (await dataService.getEventParticipants(eventId, 'confirmed')).map((person) => person.name);
  const addressOf = async (eventId: string) => (await dataService.getPlace(eventId))?.address ?? null;

  it('puts nobody on the list before they have paid, then all the way in', async () => {
    await as('Hana');
    const tasting = await dataService.createEvent(plan('Tasting', { cost: 12.5 }));
    await as('Dov');
    assert.deepEqual(await dataService.joinEvent(tasting), { status: 'pending', reason: 'payment' });
    assert.deepEqual(await listed(tasting), []);
    assert.deepEqual(await counts(tasting), { in: 0, asked: 0, waiting: 0 });
    assert.equal(await addressOf(tasting), null);

    const { url, session } = await checkout(tasting);
    assert.deepEqual([session.amount_total, session.currency, session.name], [1250, 'eur', 'Tasting']);
    assert.deepEqual([session.customer_email, session.receiptEmail], [emailOf('Dov'), emailOf('Dov')]);
    assert.match(await (await realFetch(url)).text(), /12\.50/);
    // Opening Stripe's page is not paying.
    assert.deepEqual(await callApi('/confirm-checkout', { sessionId: session.id }), { paid: false, status: 'unpaid' });
    assert.deepEqual(await listed(tasting), []);

    const back = (await realFetch(url, { method: 'POST', redirect: 'manual' })).headers.get('location')!;
    assert.equal(back, `http://localhost:5055/activity_detail?eventId=${tasting}&payment=success&session_id=${session.id}`);
    // The page asks too, a second time as it were, and it still counts once.
    assert.equal((await callApi('/confirm-checkout', { sessionId: session.id })).paid, true);
    assert.deepEqual(await listed(tasting), ['Dov']);
    assert.deepEqual(await counts(tasting), { in: 1, asked: 0, waiting: 0 });
    assert.match((await addressOf(tasting))!, /Crespin du Gast/);
    assert.equal((await dataService.getEventParticipants(tasting))[0].paidAmount, 12.5);
    await refused(checkout(tasting), /already paid/);

    // Called off: owed back, and shown to whoever moderates until it is done.
    await as('Hana');
    await dataService.cancelEvent(tasting);
    await as('Mod');
    const { refunds } = await dataService.moderate('list');
    assert.deepEqual(refunds.map(({ amount, who, stripeUrl }) => ({ amount, who, stripeUrl })), [
      { amount: 12.5, who: 'Dov', stripeUrl: `https://dashboard.stripe.com/test/payments/pi_${session.id}` },
    ]);
    assert.equal((await dataService.moderate('refunded', session.id)).refunds.length, 0);
  });

  it('lets them in when Stripe’s message is lost, or arrives twice', async () => {
    await as('Hana');
    const lost = await dataService.createEvent(plan('Lost', { cost: 5 }));
    const twice = await dataService.createEvent(plan('Twice', { cost: 5 }));
    await as('Dov');
    const first = (await checkout(lost)).session;
    await payFor(first.id, WEBHOOK, { quietly: true });
    assert.deepEqual(await listed(lost), []);
    await callApi('/confirm-checkout', { sessionId: first.id });
    assert.deepEqual(await listed(lost), ['Dov']);

    const second = (await checkout(twice)).session;
    await payFor(second.id, WEBHOOK);
    assert.equal((await tellTheApp(second, WEBHOOK)).status, 200);
    assert.deepEqual(await counts(twice), { in: 1, asked: 0, waiting: 0 });
  });

  it('gives nobody a place with someone else’s payment, or with a message Stripe did not sign', async () => {
    await as('Hana');
    const dear = await dataService.createEvent(plan('Dear', { cost: 90 }));
    await as('Dov');
    const { session } = await checkout(dear);
    await as('Cleo');
    await refused(callApi('/confirm-checkout', { sessionId: session.id }), /another user/);
    const forged = JSON.stringify({ type: 'checkout.session.completed', data: { object: { ...session, payment_status: 'paid' } } });
    const answer = await realFetch(WEBHOOK, { method: 'POST', body: forged, headers: { 'stripe-signature': 't=1,v1=no' } });
    assert.equal(answer.status, 400);
    assert.deepEqual(await listed(dear), []);
  });

  it('sends the last person back to the waitlist unharmed, and passes on a place nobody pays for', async () => {
    await as('Hana');
    const small = await dataService.createEvent(plan('Small', { cost: 8, maxAttendees: 1 }));
    await as('Dov');
    await dataService.joinEvent(small);
    await as('Cleo');
    await payFor((await checkout(small)).session.id, WEBHOOK);
    await as('Ali');
    await dataService.joinEvent(small);
    await as('Dov');
    await refused(checkout(small), /haven’t been charged, and you’re on the waitlist/);
    assert.deepEqual(await counts(small), { in: 1, asked: 0, waiting: 2 });

    await as('Cleo');
    await dataService.leaveEvent(small);
    // Dov asked first, so Dov is offered it, and does nothing.
    assert.equal((await dataService.getUserCommitment(small)) ?? null, null);
    assert.ok((await notices('Dov')).includes('payment_due'));
    assert.deepEqual(await counts(small), { in: 0, asked: 0, waiting: 1 });
    await realFetch(`${SITE}/api/daily`, { headers: { Authorization: 'Bearer local-only' } });
    assert.ok((await notices('Ali')).includes('payment_due'));
    await as('Ali');
    await payFor((await checkout(small)).session.id, WEBHOOK);
    assert.deepEqual(await listed(small), ['Ali']);
  });

  it('says so when money arrives for a place that has gone, and owes it back', async () => {
    await as('Hana');
    const full = await dataService.createEvent(plan('Turned away', { cost: 9 }));
    await as('Dov');
    const { session } = await checkout(full);
    await as('Hana');
    await dataService.declineParticipant(full, uids.Dov);
    await as('Dov');
    await payFor(session.id, WEBHOOK, { quietly: true });
    assert.deepEqual(await callApi('/confirm-checkout', { sessionId: session.id }), { paid: true, eventId: full, goingBack: 'removed' });
    assert.deepEqual(await listed(full), []);
    await as('Mod');
    assert.deepEqual((await dataService.moderate('list')).refunds.map(({ amount }) => amount), [9]);
    await dataService.moderate('refunded', session.id);
  });

  it('keeps the host out of the price of a place already paid for, and settles one made free', async () => {
    await as('Hana');
    const shifting = await dataService.createEvent(plan('Shifting', { cost: 10 }));
    await as('Dov');
    await payFor((await checkout(shifting)).session.id, WEBHOOK);
    await as('Cleo');
    await dataService.joinEvent(shifting);
    await as('Hana');
    await dataService.updateEvent(shifting, { cost: 0 });
    await as('Cleo');
    assert.equal((await dataService.joinEvent(shifting)).status, 'confirmed');
    const people = await dataService.getEventParticipants(shifting, 'confirmed');
    assert.deepEqual(people.map(({ name, paidAmount }) => [name, paidAmount]), [['Dov', 10], ['Cleo', undefined]]);
  });
});

describe('the daily job', () => {
  before(() => anotherDay('Hana'));

  const run = (secret: string) => realFetch(`${SITE}/api/daily`, { headers: { Authorization: `Bearer ${secret}` } });

  it('is refused without its secret', async () => {
    assert.equal((await run('guess')).status, 401);
  });

  it('runs clean, and says nothing twice', async () => {
    await as('Hana');
    await dataService.createEvent(plan('Soon', { startsAt: inHours(3) }));
    const first = await run('local-only');
    assert.equal(first.status, 200, await first.clone().text());
    const reminders = (await notices('Hana')).filter((kind) => kind === 'event_reminder').length;
    await run('local-only');
    assert.equal((await notices('Hana')).filter((kind) => kind === 'event_reminder').length, reminders);
  });

  it('finds what is popular, once three people agree, and says it to everyone', async () => {
    await as('Hana');
    const fair = await dataService.createEvent(plan('Book fair', { type: 'Learning' }));
    const quiet = await dataService.createEvent(plan('Quiet one', { type: 'Making' }));
    for (const [n, name] of ['Pia', 'Quin', 'Rosa'].entries()) {
      await signUp(name);
      await dataService.updateUserProfile(uids[name], { interests: ['Learning'] });
      if (n < 2) await dataService.joinEvent(fair);
      else await dataService.addToFavorites(fair);
      if (n < 2) await dataService.addToFavorites(quiet);
    }
    const said = await (await run('local-only')).json();
    assert.ok(said.trends.people >= 3, JSON.stringify(said));

    await as(null);
    const trends = (await dataService.getTrends())!;
    assert.ok(trends.everyone.events[fair] > 0 && trends.groups.learning.events[fair] > 0);
    assert.equal(trends.everyone.events[quiet], undefined);
    for (const name of ['Pia', 'Quin', 'Rosa']) assert.ok(!JSON.stringify(trends).includes(uids[name]));
  });

  it('learns from what someone does in their feed, and never writes down how near it was', async () => {
    const { flushSignals, recordSignal } = require('../lib/signals') as typeof import('../lib/signals');
    await as('Pia');
    const event = { id: 'x', type: 'Music', tags: ['Jazz'] };
    recordSignal(event, 'impression', { interest: 0.4, proximity: 0.93 });
    recordSignal(event, 'favorite');
    await flushSignals();
    const rows = await dataService.getSignals();
    assert.deepEqual(rows.map(({ action, type }) => [action, type]), [['impression', 'Music'], ['favorite', 'Music']]);
    assert.ok(!/proximity|0\.93/.test(JSON.stringify(rows)));
    await as('Quin');
    assert.deepEqual(await dataService.getSignals(), []);
  });

  it('takes distances out of old feed records, and nothing else', async () => {
    const { forgetDistances } = require('../api/_cleanup') as typeof import('../api/_cleanup');
    const db = getAdminDb();
    const record = (id: string) => db.doc(`users/${uids.Rosa}/signals/${id}`);
    const recordedAt = new Date('2026-11-20T10:00:00Z');
    const old = { eventId: 'a', action: 'impression', at: 1 };
    await Promise.all([
      record('old').set({ id: 'old', recordedAt, events: [
        { ...old, score: 5.2, features: { interest: 1, proximity: 1 } }, { eventId: 'a', action: 'open', at: 2 },
      ] }),
      record('oldest').set({ id: 'oldest', recordedAt, events: [{ ...old, score: 5.2 }] }),
      record('new').set({ id: 'new', recordedAt, events: [{ ...old, type: 'Music', features: { interest: 1 } }] }),
      // More than one page of them.
      ...Array.from({ length: 320 }, (_, n) =>
        record(`many${n}`).set({ id: `many${n}`, recordedAt, events: [{ ...old, features: { interest: 0, proximity: 0.5 } }] })),
    ]);

    assert.equal((await (await run('local-only')).json()).distances, 322);
    const read = async (id: string) => (await record(id).get()).data() as any;
    const { events, ...rest } = await read('old');
    assert.deepEqual(events, [{ ...old, total: 3, features: { interest: 1 } }, { eventId: 'a', action: 'open', at: 2 }]);
    assert.deepEqual([rest.id, rest.recordedAt.toDate()], ['old', recordedAt]);
    assert.deepEqual((await read('oldest')).events, [old]);
    assert.deepEqual((await read('new')).events, [{ ...old, type: 'Music', features: { interest: 1 } }]);
    const everything = (await db.collectionGroup('signals').get()).docs.map((doc) => JSON.stringify(doc.data())).join();
    assert.ok(!/proximity|"score"/.test(everything));

    // Again tomorrow, for old tabs; once a week is up and nothing is left, never again.
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
    assert.equal(await forgetDistances(db, inDays(1)), 0);
    await record('late').set({ id: 'late', recordedAt, events: [{ ...old, features: { proximity: 1 } }] });
    assert.equal(await forgetDistances(db, inDays(8)), 1);
    assert.equal(await forgetDistances(db, inDays(9)), 0);
    assert.equal(await forgetDistances(db, inDays(10)), 'finished');
  });

  it('signs in with Google, and knows who is new', async () => {
    // What Google vouches for, in the form the local stand-in for it accepts.
    const google = (name: string) =>
      JSON.stringify({ sub: `google-${name}`, email: emailOf(name), email_verified: true, name });
    await as(null);
    const first = await authService.signInWithGoogle(google('Uma'));
    assert.equal(first.isNewUser, true);
    assert.equal((await dataService.getUserProfile(first.user.uid))!.displayName, 'Uma');
    await dataService.updateUserProfile(first.user.uid, { bio: 'Here for the music.' });

    await as(null);
    const again = await authService.signInWithGoogle(google('Uma'));
    assert.deepEqual([again.isNewUser, again.user.uid], [false, first.user.uid]);
    assert.equal((await dataService.getUserProfile(again.user.uid))!.bio, 'Here for the music.');

    // Someone who joined with a password first keeps their account.
    await signUp('Vic');
    await as(null);
    const linked = await authService.signInWithGoogle(google('Vic'));
    assert.deepEqual([linked.isNewUser, linked.user.uid], [false, uids.Vic]);
  });

  it('never writes a blank profile over one it could not read', async () => {
    // Made elsewhere, so nothing about it is remembered here: the app opens fresh.
    const { uid } = await getAuth().createUser({ email: emailOf('Tess'), password: PASSWORD, displayName: 'Tess' });
    const theirs = { uid, displayName: 'Tess B', bio: 'Bakes on Sundays.', interests: ['Food & Drink'] };
    await getAdminDb().doc(`users/${uid}`).set(theirs);
    await as('Tess');

    await disableNetwork(db);
    const opening = dataService.ensureUserProfileFromAuthUser(auth.currentUser!).catch(() => null);
    await new Promise((wait) => setTimeout(wait, 300));
    await enableNetwork(db);
    await opening;
    assert.deepEqual((await getAdminDb().doc(`users/${uid}`).get()).data(), theirs);
    // And it opens as usual once the connection is back.
    assert.equal((await dataService.ensureUserProfileFromAuthUser(auth.currentUser!)).bio, 'Bakes on Sundays.');
  });

  it('stops emailing whoever pressed the link in one', async () => {
    const link = mail.map((message) => /https:\/\/[^"]*\/api\/emails\?[^"]*/.exec(message.html)?.[0]).find(Boolean)!;
    const { search } = new URL(link.replace(/&amp;/g, '&'));
    assert.equal((await realFetch(`${SITE}/api/emails${search}`)).status, 200);
    assert.equal((await realFetch(`${SITE}/api/emails${search}`, { method: 'POST' })).status, 200);
    const uid = new URLSearchParams(search).get('u')!;
    const settings = await getAdminDb().doc(`users/${uid}/private/settings`).get();
    assert.equal((settings.data() as any).email.reminders, false);
  });
});

describe('leaving for good', () => {
  it('removes the person, their files and their activities, and frees their places', async () => {
    await as('Bea');
    const picnic = await dataService.createEvent(plan('Picnic', { maxAttendees: 1 }));
    await as('Hana');
    await dataService.joinEvent(picnic);
    await as('Cleo');
    await dataService.joinEvent(picnic);

    await as('Hana');
    await authService.reauthenticate(PASSWORD);
    await dataService.deleteAccountAndData();

    const db = getAdminDb();
    assert.equal((await db.doc(`users/${uids.Hana}`).get()).exists, false);
    assert.equal((await db.collection('events').where('createdBy', '==', uids.Hana).get()).size, 0);
    assert.equal((await db.collection('ratings').where('rateeUid', '==', uids.Hana).get()).size, 0);
    const places = (await db.collectionGroup('place').get()).docs.map((doc) => doc.ref.parent.parent!);
    assert.ok((await Promise.all(places.map((event) => event.get()))).every((event) => event.exists));
    await refused(getAuth().getUser(uids.Hana));
    await as('Cleo');
    assert.equal((await dataService.getUserCommitment(picnic))?.status, 'confirmed');
    await as('Ali');
    assert.equal((await dataService.getUserConversations())[0].otherUserName, 'Deleted account');
    await refused(getDownloadURL(ref(storage, `events/${uids.Hana}/a.jpg`)));
  });
});
