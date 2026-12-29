import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sortEvents } from '../eventSort';
import type { Event } from '../types';

const PARIS = { latitude: 48.8566, longitude: 2.3522 };
const event = (id: string, day: number, over: Partial<Event> = {}): Event =>
  ({ id, title: id, organizer: { name: 'A' }, startsAt: `2026-12-${String(day).padStart(2, '0')}T18:00:00Z`, ...over }) as Event;
const ids = (events: Event[]) => events.map((item) => item.id).join('');

describe('sortEvents', () => {
  it('soonest first', () => {
    assert.equal(ids(sortEvents([event('b', 9), event('a', 3), event('c', 20)], 'soonest', null)), 'abc');
  });

  it('nearest first, with unlisted places last', () => {
    const list = [
      event('x', 1),
      event('far', 2, { latitude: 51.5, longitude: -0.1 }),
      event('near', 3, { latitude: 48.86, longitude: 2.35 }),
    ];
    assert.deepEqual(sortEvents(list, 'nearest', PARIS).map((item) => item.id), ['near', 'far', 'x']);
  });

  it('falls back to soonest when it does not know where you are', () => {
    const list = [event('b', 9, { latitude: 1, longitude: 1 }), event('a', 3)];
    assert.equal(ids(sortEvents(list, 'nearest', null)), 'ab');
  });

  it('free before paid, then sooner', () => {
    const list = [event('c', 1, { cost: 12 }), event('b', 9), event('a', 3, { cost: 0 })];
    assert.equal(ids(sortEvents(list, 'cheapest', null)), 'abc');
  });

  it('busiest first, but never something already full', () => {
    const list = [
      event('full', 1, { attendees: 30, maxAttendees: 30 }),
      event('some', 2, { attendees: 4, maxAttendees: 10 }),
      event('busy', 3, { attendees: 9, maxAttendees: 12 }),
    ];
    assert.deepEqual(sortEvents(list, 'popular', null).map((item) => item.id), ['busy', 'some', 'full']);
  });

  it('leaves the list it was given alone', () => {
    const list = [event('b', 9), event('a', 3)];
    sortEvents(list, 'soonest', null);
    assert.equal(ids(list), 'ba');
  });
});
