import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TRAITS, personalityScore, traitsOf } from '../personality';
import type { Event } from '../types';

const NOW = new Date('2026-12-01T12:00:00Z');
const event = (over: Partial<Event>): Event =>
  ({ id: 'e', title: 'E', organizer: { name: 'A' }, ...over }) as Event;
const inHours = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();
const none = new Set<string>();

describe('the questions', () => {
  it('offers one of each side, every time', () => {
    for (const { options } of TRAITS) {
      assert.deepEqual(options.map((option) => option.value), [-1, 1]);
    }
  });
});

describe('traitsOf', () => {
  it('reads group size as ratios, not differences', () => {
    const crowd = (maxAttendees: number) => traitsOf(event({ maxAttendees }), NOW, none).crowd!;
    assert.equal(crowd(6), -1);
    assert.equal(crowd(40), 1);
    assert.ok(crowd(15) > -0.2 && crowd(15) < 0.2);
  });

  it('takes the pace from the tags when they say more than the type', () => {
    const energy = (over: Partial<Event>) => traitsOf(event(over), NOW, none).energy!;
    assert.ok(energy({ type: 'Sports' }) > 0.5);
    assert.ok(energy({ type: 'Sports', tags: ['Yoga'] }) < -0.5);
  });

  it('knows the day itself from a fortnight away', () => {
    const planning = (hours: number) => traitsOf(event({ startsAt: inHours(hours) }), NOW, none).planning!;
    assert.ok(planning(5) < -0.8);
    assert.equal(planning(24 * 14), 1);
  });

  it('has no opinion on familiar without a history', () => {
    assert.equal(traitsOf(event({ type: 'Music' }), NOW, none).novelty, null);
    assert.equal(traitsOf(event({ type: 'Music' }), NOW, new Set(['music'])).novelty, -1);
    assert.equal(traitsOf(event({ type: 'Games' }), NOW, new Set(['music'])).novelty, 1);
  });

  it('says nothing about what an activity leaves out', () => {
    assert.deepEqual(traitsOf(event({}), NOW, none), {
      crowd: null, energy: null, planning: null, novelty: null,
    });
  });
});

describe('personalityScore', () => {
  const quiet = event({ maxAttendees: 6, type: 'Health & Wellness' });
  const loud = event({ maxAttendees: 60, type: 'Music', tags: ['DJ'] });

  it('is neutral for someone who skipped the questions', () => {
    for (const answers of [null, undefined, {}]) {
      assert.deepEqual(personalityScore(quiet, answers, NOW), { score: 0.5, reason: null });
    }
  });

  it('is neutral when the activity says nothing on the traits that were answered', () => {
    assert.equal(personalityScore(event({}), { crowd: 1 }, NOW).score, 0.5);
  });

  it('tells the two kinds of evening apart in both directions', () => {
    const homebody = { crowd: -1, energy: -1 } as const;
    const partygoer = { crowd: 1, energy: 1 } as const;
    assert.ok(personalityScore(quiet, homebody, NOW).score > 0.9);
    assert.ok(personalityScore(loud, homebody, NOW).score < 0.1);
    assert.ok(personalityScore(loud, partygoer, NOW).score > 0.9);
    assert.ok(personalityScore(quiet, partygoer, NOW).score < 0.1);
  });

  it('gives a reason only when something really fits', () => {
    assert.match(personalityScore(quiet, { crowd: -1 }, NOW).reason ?? '', /small group/);
    assert.equal(personalityScore(loud, { crowd: -1 }, NOW).reason, null);
  });
});
