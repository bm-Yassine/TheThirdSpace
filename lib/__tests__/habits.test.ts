import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { habitScore, habitsFrom, type SignalAction, type SignalRow } from '../habits';
import { rankEvents } from '../recommend';
import type { Event } from '../types';

const NOW = new Date('2027-01-08T10:00:00Z');
const DAY = 86_400_000;
const row = (eventId: string, action: SignalAction, type: string, daysAgo = 1, tags: string[] = []): SignalRow =>
  ({ eventId, action, type, tags, at: NOW.getTime() - daysAgo * DAY });
const activity = (id: string, type: string, tags: string[] = []) =>
  ({ id, title: id, type, tags, startsAt: new Date(NOW.getTime() + 2 * DAY).toISOString(), organizer: { name: 'A' } }) as Event;
const score = (rows: SignalRow[], type = 'Music', tags: string[] = []) => habitScore({ type, tags }, habitsFrom(rows, NOW));

describe('what someone’s own taps say', () => {
  it('says nothing about someone who has done nothing', () => {
    assert.equal(score([]), 0.5);
    assert.equal(score([row('a', 'join', 'Sports')]), 0.5);
  });

  it('counts joining for more than saving, and saving for more than opening', () => {
    const [open, save, join] = (['open', 'favorite', 'join'] as const).map((action) => score([row('a', action, 'Music')]));
    assert.ok(0.5 < open && open < save && save < join && join <= 1);
  });

  it('grows surer the more often they go', () => {
    const after = (times: number) => score(Array.from({ length: times }, (_, n) => row(`e${n}`, 'join', 'Music')));
    assert.ok(after(3) - after(1) > 0.1);
    assert.ok(after(9) <= 1);
  });

  it('takes it back when they change their mind', () => {
    assert.equal(score([row('a', 'favorite', 'Music'), row('a', 'unfavorite', 'Music')]), 0.5);
    assert.ok(score([row('a', 'leave', 'Music')]) < 0.5);
  });

  it('hardly minds something going by: the feed moves by itself', () => {
    const once = score([row('a', 'impression', 'Music')]);
    assert.ok(once < 0.5 && once > 0.48);
    const always = score(Array.from({ length: 200 }, (_, n) => row(`e${n}`, 'impression', 'Music')));
    assert.ok(always > 0.3, 'ignoring a lot is never as strong as wanting');
  });

  it('does not take five looks at one thing for five times the interest', () => {
    assert.equal(score([row('a', 'open', 'Music')]), score(Array.from({ length: 5 }, () => row('a', 'open', 'Music'))));
  });

  it('forgets', () => {
    assert.ok(score([row('a', 'join', 'Music', 90)]) < score([row('a', 'join', 'Music', 1)]));
  });

  it('learns tags as well as types', () => {
    assert.ok(score([row('a', 'join', 'Social', 1, ['Jazz'])], 'Music', ['jazz']) > 0.5);
  });

  it('counts the days something was passed by, unless they touched it', () => {
    const { passed } = habitsFrom(
      [row('a', 'impression', 'Music', 1), row('a', 'impression', 'Music', 1), row('a', 'impression', 'Music', 3), row('b', 'impression', 'Music'), row('b', 'open', 'Music')],
      NOW
    );
    assert.deepEqual([...passed], [['a', 2]]);
  });

  it('changes the order of the feed, and says why', () => {
    const events = [activity('run', 'Sports'), activity('gig', 'Music')];
    const order = (rows: SignalRow[]) => rankEvents(events, { interests: [], coords: null, now: NOW, habits: habitsFrom(rows, NOW) });
    assert.equal(order([row('x', 'join', 'Music')])[0].event.id, 'gig');
    assert.equal(order([row('x', 'join', 'Sports')])[0].event.id, 'run');
    const says = (rows: SignalRow[]) => order(rows)[0].reasons.some(({ text }) => text === 'Like others you’ve picked');
    assert.ok(says([row('x', 'join', 'Music')]));
    assert.ok(!says([row('gig', 'favorite', 'Music')]), 'not of the very one they picked');
  });
});
