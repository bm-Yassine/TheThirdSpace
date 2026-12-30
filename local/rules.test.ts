import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';

import {
  addDoc, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';

import { API_PORT, as, dataService, db, getAdminDb, inHours, plan, signUp, uids, wipe } from './client';
import { startServer } from './server';

/**
 * What somebody could try by going around the app: the same database, the same
 * public key, and requests of their own making. Every one of these must fail.
 */

let server: Server;
let dinner = '';
let past = '';
let thread = '';

const admin = () => getAdminDb();
const at = (path: string) => doc(db, path);
const denied = (attempt: Promise<unknown>) =>
  assert.rejects(attempt, (error: any) => {
    assert.equal(error.code, 'permission-denied', String(error));
    return true;
  });

before(async () => {
  await wipe();
  server = await startServer(API_PORT);
  // Vera hosts, Gus has a place, Eve has neither.
  for (const name of ['Vera', 'Gus', 'Eve']) await signUp(name);
  await as('Vera');
  dinner = await dataService.createEvent(plan('Dinner', { requiresApproval: true }));
  past = await dataService.createEvent(plan('Last week'));
  await as('Gus');
  await dataService.joinEvent(dinner);
  await dataService.joinEvent(past);
  thread = await dataService.getOrCreateConversation(uids.Vera);
  await dataService.sendMessage(thread, 'See you there');
  await dataService.addToFavorites(dinner);
  await as('Vera');
  await dataService.approveParticipant(dinner, uids.Gus);
  await admin().doc(`events/${past}`).update({ startsAt: inHours(-5), endsAt: inHours(-3) });
  await Promise.all([
    admin().doc(`users/${uids.Vera}/private/settings`).set({ email: { weekly: true } }),
    admin().doc(`users/${uids.Vera}/blocked/${uids.Eve}`).set({ uid: uids.Eve }),
    admin().doc(`users/${uids.Vera}/pushTokens/phone`).set({ token: 'x' }),
    admin().doc('payments/cs_1').set({ payerUid: uids.Gus, eventId: dinner, amount: 5, status: 'completed' }),
    admin().doc('reports/r1').set({ reporterUid: uids.Gus, targetId: uids.Vera, reason: 'Spam', status: 'open' }),
  ]);
});
after(() => server.close());

describe('someone without an account', () => {
  before(() => as(null));

  it('can look at activities, and at nothing about people', async () => {
    assert.ok((await getDoc(at(`events/${dinner}`))).exists());
    for (const path of [
      `users/${uids.Vera}`, `events/${dinner}/participants/${uids.Gus}`, `events/${dinner}/place/exact`,
      `conversations/${thread}`, 'payments/cs_1', 'reports/r1', `suspensions/${uids.Vera}`,
    ]) await denied(getDoc(at(path)));
    for (const name of ['users', 'ratings', 'conversations', 'payments', 'reports', 'suspensions']) {
      await denied(getDocs(collection(db, name)));
    }
  });

  it('can write nothing', async () => {
    await denied(addDoc(collection(db, 'events'), { title: 'Spam', status: 'active' }));
    await denied(updateDoc(at(`events/${dinner}`), { title: 'Spam' }));
    await denied(setDoc(at('users/ghost'), { displayName: 'Ghost' }));
    await denied(addDoc(collection(db, 'reports'), { reporterUid: 'ghost', targetId: uids.Vera, reason: 'x' }));
  });
});

describe('another member', () => {
  before(() => as('Eve'));

  it('cannot read what is private to someone', async () => {
    for (const path of [
      'private/settings', `favorites/${dinner}`, `blocked/${uids.Eve}`, 'pushTokens/phone', `commitments/${dinner}`,
      `createdEvents/${dinner}`, 'notifications/any', 'signals/any', 'ratedEvents/any',
    ]) await denied(getDoc(at(`users/${uids.Vera}/${path}`)));
    for (const path of [
      `events/${dinner}/place/exact`, `conversations/${thread}`, `conversations/${thread}/messages/any`,
      'payments/cs_1', 'reports/r1', `suspensions/${uids.Vera}`,
    ]) await denied(getDoc(at(path)));
  });

  it('cannot fish for it across everyone at once', async () => {
    await denied(getDocs(query(collectionGroup(db, 'blocked'), where('uid', '==', uids.Eve))));
    await denied(getDocs(collectionGroup(db, 'private')));
    await denied(getDocs(collectionGroup(db, 'place')));
    await denied(getDocs(collectionGroup(db, 'messages')));
    await denied(getDocs(collection(db, 'conversations')));
  });

  it('cannot change someone else’s profile, or put an email address in their own', async () => {
    await denied(updateDoc(at(`users/${uids.Vera}`), { displayName: 'Hacked' }));
    await denied(deleteDoc(at(`users/${uids.Vera}`)));
    await denied(updateDoc(at(`users/${uids.Eve}`), { email: 'eve@example.test' }));
  });

  it('cannot write to someone’s inbox, even their own', async () => {
    const notice = { title: 'You won', body: 'Click here', createdAt: new Date() };
    await denied(addDoc(collection(db, `users/${uids.Vera}/notifications`), notice));
    await denied(addDoc(collection(db, `users/${uids.Eve}/notifications`), notice));
  });

  it('cannot touch an activity that is not theirs', async () => {
    await denied(updateDoc(at(`events/${dinner}`), { title: 'Mine now' }));
    await denied(updateDoc(at(`events/${dinner}`), { createdBy: uids.Eve }));
    await denied(deleteDoc(at(`events/${dinner}`)));
    await denied(setDoc(at(`events/${dinner}/place/exact`), { location: 'My cellar' }));
  });

  it('cannot let themselves in', async () => {
    await denied(setDoc(at(`events/${dinner}/participants/${uids.Eve}`), { uid: uids.Eve, status: 'confirmed' }));
    await denied(setDoc(at(`users/${uids.Eve}/commitments/${dinner}`), { eventId: dinner, status: 'confirmed' }));
    await denied(updateDoc(at(`events/${dinner}`), { attendees: 50 }));
  });

  it('cannot say they paid, or call off a suspension', async () => {
    await denied(setDoc(at('payments/cs_eve'), { payerUid: uids.Eve, status: 'completed' }));
    await denied(deleteDoc(at(`suspensions/${uids.Eve}`)));
  });

  it('cannot join a conversation, write in it, or start one between other people', async () => {
    const say = (senderId: string) => ({ senderId, text: 'Hi', createdAt: new Date() });
    await denied(updateDoc(at(`conversations/${thread}`), { participantIds: [uids.Gus, uids.Eve] }));
    await denied(addDoc(collection(db, `conversations/${thread}/messages`), say(uids.Eve)));
    await denied(addDoc(collection(db, `conversations/${thread}/messages`), say(uids.Gus)));
    await denied(setDoc(at('conversations/fake'), { participantIds: [uids.Vera, uids.Gus] }));
  });

  it('cannot rate people they never met, or in someone else’s name', async () => {
    const rate = (raterUid: string, rateeUid: string) =>
      setDoc(at(`ratings/${past}_${raterUid}_${rateeUid}`), { eventId: past, raterUid, rateeUid, stars: 1 });
    await denied(rate(uids.Eve, uids.Vera));
    await denied(rate(uids.Gus, uids.Vera));
    await denied(rate(uids.Eve, uids.Eve));
  });

  it('cannot report in someone else’s name, or edit the music library', async () => {
    await denied(addDoc(collection(db, 'reports'), { reporterUid: uids.Gus, targetId: uids.Vera, reason: 'x' }));
    await denied(setDoc(at('musicTracks/x'), { title: 'x' }));
    await denied(setDoc(at('anything/else'), { a: 1 }));
  });
});

describe('a guest', () => {
  before(() => as('Gus'));

  it('knows the address, and cannot change it', async () => {
    assert.equal((await dataService.getPlace(dinner))?.location, 'Le Perchoir');
    await denied(updateDoc(at(`events/${dinner}/place/exact`), { location: 'Elsewhere' }));
  });

  it('cannot change their own place', async () => {
    const row = at(`events/${dinner}/participants/${uids.Gus}`);
    await denied(updateDoc(row, { paymentStatus: 'completed' }));
    await denied(deleteDoc(row));
    await denied(updateDoc(at(`users/${uids.Gus}/commitments/${dinner}`), { status: 'waitlisted' }));
  });

  it('cannot change what was said, or what the other person is called', async () => {
    const [message] = await dataService.getConversationMessages(thread);
    await denied(updateDoc(at(`conversations/${thread}/messages/${message.id}`), { text: 'Something else' }));
    await denied(updateDoc(at(`conversations/${thread}`), { [`participantProfiles.${uids.Vera}.displayName`]: 'Fool' }));
    await denied(addDoc(collection(db, `conversations/${thread}/messages`), {
      senderId: uids.Vera, text: 'I owe Gus money', createdAt: new Date(),
    }));
    await denied(addDoc(collection(db, `conversations/${thread}/messages`), {
      senderId: uids.Gus, text: 'x'.repeat(2001), createdAt: new Date(),
    }));
  });

  it('can withdraw a rating they gave, and not one they got', async () => {
    const ratingOf = (from: string, to: string) => at(`ratings/${past}_${from}_${to}`);
    await setDoc(ratingOf(uids.Gus, uids.Vera), { eventId: past, raterUid: uids.Gus, rateeUid: uids.Vera, stars: 5 });
    await as('Vera');
    await denied(deleteDoc(ratingOf(uids.Gus, uids.Vera)));
    await denied(updateDoc(ratingOf(uids.Gus, uids.Vera), { stars: 1 }));
    await as('Gus');
    await deleteDoc(ratingOf(uids.Gus, uids.Vera));
  });
});

describe('a host', () => {
  before(() => as('Vera'));

  it('cannot decide the numbers, or what the server decides', async () => {
    for (const change of [
      { attendees: 99 }, { pendingCount: 7 }, { waitlistCount: 5 }, { status: 'cancelled' }, { createdBy: uids.Gus },
      { statusBefore: 'active' }, { toldAbout: '' }, { cost: 0.2 }, { cost: -5 }, { cost: 'free' },
    ]) await denied(updateDoc(at(`events/${dinner}`), change));
    await denied(deleteDoc(at(`events/${dinner}`)));
    await denied(updateDoc(at(`events/${dinner}/participants/${uids.Gus}`), { status: 'declined' }));
  });

  it('cannot put one up in someone else’s name, already full, or at a price no card can pay', async () => {
    const event = (changes: object) => ({
      title: 'New', createdBy: uids.Vera, status: 'active', attendees: 0, pendingCount: 0, waitlistCount: 0, cost: 0, ...changes,
    });
    for (const change of [
      { createdBy: uids.Gus }, { attendees: 40 }, { status: 'removed' }, { title: '' }, { title: 'x'.repeat(121) }, { cost: -5 }, { cost: 0.2 }, { cost: 'free' },
    ]) await denied(addDoc(collection(db, 'events'), event(change)));
  });

  it('cannot put an address on an activity that is not theirs while making one that is', async () => {
    await as('Eve');
    const batch = writeBatch(db);
    batch.set(at('events/evil'), {
      title: 'New', createdBy: uids.Eve, status: 'active', attendees: 0, pendingCount: 0, waitlistCount: 0, cost: 0,
    });
    batch.set(at(`events/${dinner}/place/exact`), { location: 'My cellar' });
    await denied(batch.commit());
  });
});

describe('someone who has not confirmed their address', () => {
  before(() => signUp('New', { confirmed: false }));

  it('cannot host or write to someone first', async () => {
    await denied(dataService.createEvent(plan('Too soon')));
    await denied(dataService.getOrCreateConversation(uids.Vera));
  });
});
