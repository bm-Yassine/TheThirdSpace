import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { levelOf, newlyEarned, stampsFor, type History } from '../stamps';
import type { Event } from '../types';

const event = (over: Partial<Event> = {}): Event =>
  ({ id: Math.random(), title: 'E', organizer: { name: 'A' }, attendees: 4, ...over }) as Event;
const times = (count: number, over: Partial<Event> = {}) => Array.from({ length: count }, () => event(over));
const history = (over: Partial<History> = {}): History => ({ attended: [], hosted: [], ratingCount: 0, ...over });
const earned = (value: History) => stampsFor(value).filter((stamp) => stamp.earned).map((stamp) => stamp.id).sort();

describe('levelOf', () => {
  it('starts everyone somewhere, with a next step', () => {
    assert.deepEqual(levelOf(history()), { name: 'Newcomer', progress: 0, next: 'Regular', remaining: 3 });
  });

  it('moves up with every activity', () => {
    assert.equal(levelOf(history({ attended: times(3) })).name, 'Regular');
    assert.equal(levelOf(history({ attended: times(10) })).name, 'Local');
    const level = levelOf(history({ attended: times(6) }));
    assert.equal(level.remaining, 4);
    assert.ok(level.progress > 0.4 && level.progress < 0.45);
  });

  it('counts hosting double, but only if somebody came', () => {
    assert.equal(levelOf(history({ hosted: times(2) })).name, 'Regular');
    assert.equal(levelOf(history({ hosted: times(9, { attendees: 0 }) })).name, 'Newcomer');
  });

  it('is full at the top rather than running over', () => {
    assert.deepEqual(levelOf(history({ attended: times(80) })), { name: 'Pillar', progress: 1, next: null, remaining: 0 });
  });
});

describe('stampsFor', () => {
  it('gives nothing for nothing', () => {
    assert.deepEqual(earned(history()), []);
  });

  it('marks the first one', () => {
    assert.deepEqual(earned(history({ attended: [event({ startsAt: '2026-06-01T15:00:00' })] })), ['first']);
  });

  it('needs three different kinds, not three of the same', () => {
    const same = history({ attended: times(3, { type: 'Music' }) });
    const mixed = history({ attended: ['Music', 'Games', 'Sports'].map((type) => event({ type })) });
    assert.ok(!earned(same).includes('curious'));
    assert.ok(earned(mixed).includes('curious'));
  });

  it('knows the morning from the night', () => {
    const morning = earned(history({ attended: [event({ startsAt: '2026-06-01T08:00:00' })] }));
    const night = earned(history({ attended: [event({ startsAt: '2026-06-01T22:30:00' })] }));
    assert.ok(morning.includes('early') && !morning.includes('late'));
    assert.ok(night.includes('late') && !night.includes('early'));
  });

  it('shows how far along the rest are, nearest first', () => {
    const rest = stampsFor(history({ attended: times(4, { type: 'Music', startsAt: '2026-06-01T15:00:00' }) })).filter((s) => !s.earned);
    assert.equal(rest[0].id, 'five');
    assert.deepEqual([rest[0].have, rest[0].need], [4, 5]);
  });

  it('never counts past what is needed', () => {
    for (const stamp of stampsFor(history({ attended: times(60), hosted: times(20), ratingCount: 90 }))) {
      assert.ok(stamp.have <= stamp.need, stamp.id);
    }
  });
});

describe('newlyEarned', () => {
  it('names only what this one completed', () => {
    const before = history({ attended: times(4, { startsAt: '2026-06-01T15:00:00' }) });
    const after = { ...before, attended: [...before.attended, event({ startsAt: '2026-06-02T15:00:00' })] };
    assert.deepEqual(newlyEarned(before, after).map((stamp) => stamp.id), ['five']);
  });
});
