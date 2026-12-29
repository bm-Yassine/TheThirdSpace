import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { eraseAccount } from '../../api/_account';
import { join } from '../../api/_participation';
import { fakeFirestore } from './helpers/fakeFirestore';

const soon = new Date(Date.now() + 48 * 3_600_000).toISOString();
const activity = (createdBy: string, over = {}) => ({
  title: 'E', createdBy, status: 'active', startsAt: soon, attendees: 0, pendingCount: 0, waitlistCount: 0,
  maxAttendees: 1, cost: 0, ...over,
});

const build = async () => {
  const db = fakeFirestore({
    'users/ana': { displayName: 'Ana Petit' },
    'users/ben': { displayName: 'Ben' },
    'users/ana/private/settings': { weekly: true },
    'users/ana/favorites/x': { eventId: 'x' },
    'events/hers': activity('ana'),
    'events/his': activity('ben'),
    'conversations/c': {
      participantIds: ['ana', 'ben'],
      participantProfiles: { ana: { displayName: 'Ana Petit' }, ben: { displayName: 'Ben' } },
      lastMessage: 'My number is 06…', lastMessageSenderId: 'ana',
    },
    'conversations/c/messages/1': { senderId: 'ana', text: 'My number is 06…' },
    'conversations/c/messages/2': { senderId: 'ben', text: 'Thanks' },
    'ratings/1': { raterUid: 'ben', rateeUid: 'ana' },
    'ratings/2': { raterUid: 'ana', rateeUid: 'ben' },
    'ratings/3': { raterUid: 'ben', rateeUid: 'cleo' },
    'reports/r': { reporterUid: 'ana', targetId: 'zed', reason: 'spam' },
  });
  await join(db as any, 'hers', 'ben');
  await join(db as any, 'his', 'ana');
  await join(db as any, 'his', 'cleo');
  await eraseAccount(db as any, 'ana');
  return db;
};

describe('erasing an account', () => {
  it('leaves nothing anywhere that says who they were', async () => {
    const db = await build();
    const left = JSON.stringify([
      ...db.list('users/ana'), ...db.list('conversations/'), ...db.list('events/'), ...db.list('ratings/'), ...db.list('reports/'),
    ]);
    assert.doesNotMatch(left, /Ana|Petit|My number/);
    assert.equal(db.list('users/ana').length, 0);
  });

  it('tells the people who were coming, and takes the activity down', async () => {
    const db = await build();
    assert.deepEqual(db.list('users/ben/notifications/').map((note) => note.kind), ['event_cancelled']);
    assert.equal(db.read('events/hers'), undefined);
  });

  it('gives their place to whoever was next', async () => {
    const db = await build();
    assert.equal(db.read('events/his/participants/cleo')!.status, 'confirmed');
    assert.equal(db.read('events/his')!.attendees, 1);
  });

  it("keeps what is other people's", async () => {
    const db = await build();
    assert.equal(db.read('conversations/c/messages/2')!.text, 'Thanks');
    assert.equal(db.read('ratings/3')!.rateeUid, 'cleo');
    assert.equal(db.read('reports/r')!.targetId, 'zed');
  });
});
