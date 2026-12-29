import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { closeReports, letBack, loadQueue, putBack, suspend, takeDown } from '../../api/_moderation';
import { join, setCancelled } from '../../api/_participation';
import { fakeFirestore } from './helpers/fakeFirestore';

const soon = new Date(Date.now() + 48 * 3_600_000).toISOString();
const activity = { title: 'Supper club', createdBy: 'host', status: 'active', startsAt: soon, attendees: 0, pendingCount: 0, waitlistCount: 0, maxAttendees: 9, cost: 0 };
const report = (targetType: string, targetId: string, reporterUid = 'ana') => ({
  targetType, targetId, reporterUid, reason: 'scam', details: 'Hm', status: 'open', createdAt: new Date(),
});

const world = () => {
  const db = fakeFirestore({
    'events/e': activity,
    'events/old': { ...activity, title: 'Off already', status: 'cancelled' },
    'users/ana': { displayName: 'Ana' },
    'users/host': { displayName: 'Max' },
    'reports/1': report('event', 'e'),
    'reports/2': report('event', 'e', 'ben'),
    'reports/3': report('user', 'host'),
  });
  return { db: db as any, read: db.read, told: (uid: string) => db.list(`users/${uid}/notifications/`).map((n) => n.kind) };
};

describe('the moderation queue', () => {
  it('shows each thing once, most reported first, without saying who reported it', async () => {
    const { db } = world();
    const queue = await loadQueue(db);
    assert.deepEqual(queue.reported.map((item) => [item.title, item.reports.length]), [['Supper club', 2], ['Max', 1]]);
    assert.ok(!JSON.stringify(queue).includes('ana'));
  });

  it('forgets what was looked at and found fine', async () => {
    const { db, read } = world();
    await closeReports(db, 'e', 'dismissed');
    assert.deepEqual((await loadQueue(db)).reported.map((item) => item.title), ['Max']);
    assert.equal(read('events/e')!.status, 'active');
  });
});

describe('taking down', () => {
  it('tells the guests and the host, keeps the host from reviving it, and can be undone', async () => {
    const { db, read, told } = world();
    await join(db, 'e', 'ana');
    await takeDown(db, 'e');
    assert.equal(read('events/e')!.status, 'removed');
    assert.deepEqual([told('ana'), told('host')], [['event_removed'], ['event_removed']]);
    await assert.rejects(setCancelled(db, 'e', 'host', false), /taken down/);
    assert.deepEqual((await loadQueue(db)).removed, [{ id: 'e', title: 'Supper club' }]);

    await putBack(db, 'e');
    assert.equal(read('events/e')!.status, 'active');
    assert.equal(read('users/ana/commitments/e')!.status, 'confirmed');
  });

  it('puts a cancelled one back as cancelled', async () => {
    const { db, read } = world();
    await takeDown(db, 'old');
    await putBack(db, 'old');
    assert.equal(read('events/old')!.status, 'cancelled');
  });
});

describe('suspending', () => {
  it('takes down what is coming up and stops them joining, until let back', async () => {
    const { db, read } = world();
    assert.deepEqual(await suspend(db, 'host'), { takenDown: 1 });
    assert.equal(read('events/e')!.status, 'removed');
    await suspend(db, 'ana');
    await putBack(db, 'e');
    await assert.rejects(join(db, 'e', 'ana'), /can’t join/);
    await letBack(db, 'ana');
    assert.equal((await join(db, 'e', 'ana')).status, 'confirmed');
  });
});
