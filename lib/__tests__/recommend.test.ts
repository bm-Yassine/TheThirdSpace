import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  interestScore,
  noveltyScore,
  priceFitScore,
  proximityScore,
  rankEvents,
  reputationScore,
  scoreEvent,
  socialProofScore,
  timingScore,
  type RecommendContext,
} from '../recommend';
import { NO_HABITS } from '../habits';
import type { Event } from '../types';

const NOW = new Date('2026-09-10T12:00:00');
const PARIS = { latitude: 48.8566, longitude: 2.3522 };

const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();

const makeEvent = (over: Partial<Event> = {}): Event =>
  ({
    id: Math.random().toString(36).slice(2),
    title: 'Event',
    organizer: { name: 'Someone' },
    startsAt: hoursFromNow(48),
    tags: [],
    cost: 0,
    ...over,
  }) as Event;

const context = (over: Partial<RecommendContext> = {}): RecommendContext => ({
  interests: [],
  coords: null,
  now: NOW,
  ...over,
});

describe('interestScore', () => {
  it('rewards a stated interest matching a tag', () => {
    const r = interestScore(makeEvent({ tags: ['Live Music'] }), ['Live Music']);
    assert.ok(r.score > 0, 'expected a positive match');
    // Original casing is preserved, because this string is shown to the user.
    assert.deepEqual(r.matched, ['Live Music']);
  });

  it('is case-insensitive', () => {
    assert.ok(interestScore(makeEvent({ tags: ['LIVE MUSIC'] }), ['live music']).score > 0);
  });

  it('scores zero when nothing overlaps', () => {
    assert.equal(interestScore(makeEvent({ tags: ['Chess'] }), ['Bouldering']).score, 0);
  });

  it('weighs a revealed preference below a stated one', () => {
    const stated = interestScore(makeEvent({ tags: ['Food'] }), ['Food'], []);
    const revealed = interestScore(makeEvent({ tags: ['Food'] }), [], ['Food']);
    assert.ok(revealed.score < stated.score, 'revealed should count for less');
    assert.ok(revealed.score > 0, 'revealed should still count');
  });

  it('does not let a heavily tagged event win on tag count alone', () => {
    const focused = interestScore(makeEvent({ tags: ['Jazz'] }), ['Jazz']);
    const spammy = interestScore(
      makeEvent({ tags: ['Jazz', 'A', 'B', 'C', 'D', 'E', 'F'] }),
      ['Jazz']
    );
    assert.ok(spammy.score <= focused.score, 'tag spam should not outrank a focused match');
  });

  it('returns zero for an untagged event rather than throwing', () => {
    assert.equal(interestScore(makeEvent({ tags: [], type: undefined }), ['Food']).score, 0);
  });
});

describe('proximityScore', () => {
  it('scores a nearby event above a distant one', () => {
    const near = proximityScore(makeEvent({ latitude: 48.86, longitude: 2.35 }), PARIS);
    const far = proximityScore(makeEvent({ latitude: 51.5, longitude: -0.12 }), PARIS);
    assert.ok(near.score > far.score);
    assert.ok(far.score < 0.01, 'another city should be effectively zero');
  });

  it('is neutral, not punitive, when the distance is unknown', () => {
    const r = proximityScore(makeEvent(), null);
    assert.equal(r.km, null);
    assert.ok(r.score > 0.3 && r.score < 0.6, 'unknown distance should sit mid-range');
  });
});

describe('timingScore', () => {
  it('peaks inside the next three days', () => {
    assert.equal(timingScore(makeEvent({ startsAt: hoursFromNow(48) }), NOW), 1);
  });

  it('scores an event already started at zero', () => {
    assert.equal(timingScore(makeEvent({ startsAt: hoursFromNow(-1) }), NOW), 0);
  });

  it('discounts something imminent, which is hard to plan for', () => {
    assert.ok(timingScore(makeEvent({ startsAt: hoursFromNow(2) }), NOW) < 1);
  });

  it('decays for the distant future', () => {
    const week = timingScore(makeEvent({ startsAt: hoursFromNow(24 * 6) }), NOW);
    const month = timingScore(makeEvent({ startsAt: hoursFromNow(24 * 40) }), NOW);
    assert.ok(month < week);
  });
});

describe('socialProofScore', () => {
  it('peaks when an event is clearly happening but has room', () => {
    const healthy = socialProofScore(makeEvent({ attendees: 7, maxAttendees: 10 }));
    const empty = socialProofScore(makeEvent({ attendees: 0, maxAttendees: 10 }));
    assert.ok(healthy > empty, 'an empty event reads as risky');
  });

  it('drops sharply once full, since it cannot be joined', () => {
    const full = socialProofScore(makeEvent({ attendees: 10, maxAttendees: 10 }));
    assert.ok(full < 0.2);
  });

  it('handles uncapped events without dividing by zero', () => {
    const r = socialProofScore(makeEvent({ attendees: 6, maxAttendees: 0 }));
    assert.ok(Number.isFinite(r) && r > 0 && r <= 1);
  });
});

describe('reputationScore', () => {
  it('is neutral for an organizer with no ratings', () => {
    assert.equal(reputationScore(undefined, 0), 0.5);
  });

  it('trusts a well-rated organizer more once there are several ratings', () => {
    const few = reputationScore(5, 1);
    const many = reputationScore(5, 10);
    assert.ok(many > few, 'confidence should grow with rating count');
  });

  it('penalises a poorly rated organizer', () => {
    assert.ok(reputationScore(1.5, 10) < 0.5);
  });
});

describe('priceFitScore', () => {
  it('scores free events highest', () => {
    assert.equal(priceFitScore(makeEvent({ cost: 0 })), 1);
  });

  it('falls off above what the user typically spends', () => {
    const usual = priceFitScore(makeEvent({ cost: 15 }), 15);
    const steep = priceFitScore(makeEvent({ cost: 90 }), 15);
    assert.ok(steep < usual);
    assert.ok(steep >= 0, 'never negative');
  });
});

describe('weather in the ranking', () => {
  const picnic = makeEvent({ id: 'picnic', type: 'Outdoor' });
  const museum = makeEvent({ id: 'museum', type: 'Arts & Culture' });
  const sky = (value: 'clear' | 'rain') => () => ({ sky: value, temperature: 18, daysAhead: 1 }) as const;

  it('puts the indoor activity first when it will rain', () => {
    const ranked = rankEvents([picnic, museum], context({ weatherFor: sky('rain') }));
    assert.equal(ranked[0].event.id, 'museum');
  });

  it('puts the outdoor activity first under a clear sky', () => {
    const ranked = rankEvents([museum, picnic], context({ weatherFor: sky('clear') }));
    assert.equal(ranked[0].event.id, 'picnic');
  });

  it('says so', () => {
    const wet = scoreEvent(picnic, context({ weatherFor: sky('rain') }));
    assert.ok(wet.reasons.some((r) => r.kind === 'weather' && r.text === 'Rain likely, 18°'));
  });

  it('changes nothing without a forecast', () => {
    const [a, b] = [scoreEvent(picnic, context()), scoreEvent(picnic, context({ weatherFor: () => null }))];
    assert.equal(a.score, b.score);
  });
});

describe('personality in the ranking', () => {
  it('puts a small table ahead of a crowd for someone who likes few people', () => {
    const table = makeEvent({ id: 'table', maxAttendees: 6 });
    const crowd = makeEvent({ id: 'crowd', maxAttendees: 80 });
    const quiet = rankEvents([crowd, table], context({ personality: { crowd: -1 } }));
    const loud = rankEvents([table, crowd], context({ personality: { crowd: 1 } }));
    assert.equal(quiet[0].event.id, 'table');
    assert.equal(loud[0].event.id, 'crowd');
  });
});

describe('familiar faces in the ranking', () => {
  it('lifts an activity people you have met are going to, and leads with it', () => {
    const known = makeEvent({ id: 'known', tags: ['Live Music'] });
    const other = makeEvent({ id: 'other', tags: ['Live Music'] });
    const ranked = rankEvents(
      [other, known],
      context({ interests: ['Live Music'], familiarCount: (e) => (e.id === 'known' ? 2 : 0) })
    );
    assert.equal(ranked[0].event.id, 'known');
    assert.deepEqual(ranked[0].reasons[0], { kind: 'people', text: '2 people you’ve met are going' });
  });
});

describe('what people say about the host', () => {
  it('puts the better rated host first', () => {
    const [a, b] = [makeEvent({ id: 'liked' }), makeEvent({ id: 'not' })];
    const ranked = rankEvents(
      [b, a],
      context({ ratingOf: (e) => ({ averageStars: e.id === 'liked' ? 4.9 : 2, ratingCount: 8 }) })
    );
    assert.equal(ranked[0].event.id, 'liked');
  });
});

describe('what someone has already settled', () => {
  it('goes last, however well it fits', () => {
    const going = makeEvent({ id: 'going', tags: ['Live Music'] });
    const other = makeEvent({ id: 'other', tags: ['Chess'] });
    const ranked = rankEvents(
      [going, other],
      context({ interests: ['Live Music'], settled: (e) => e.id === 'going' })
    );
    assert.deepEqual(ranked.map((r) => r.event.id), ['other', 'going']);
  });
});

describe('noveltyScore', () => {
  it('lets something already passed by make way, more each day', () => {
    const e = makeEvent({ id: 'x' });
    const after = (days: number) => noveltyScore(e, { ...NO_HABITS, passed: new Map([['x', days]]) });
    assert.equal(after(0), 1);
    assert.ok(after(1) < 1 && after(3) < after(1) && after(3) > 0);
  });
});

describe('rankEvents', () => {
  it('puts a matching, nearby, well-timed event first', () => {
    const match = makeEvent({
      id: 'match',
      tags: ['Live Music'],
      latitude: 48.857,
      longitude: 2.353,
      attendees: 7,
      maxAttendees: 10,
    });
    const mismatch = makeEvent({
      id: 'mismatch',
      tags: ['Chess'],
      latitude: 51.5,
      longitude: -0.12,
      attendees: 0,
      maxAttendees: 10,
      startsAt: hoursFromNow(24 * 40),
    });

    const ranked = rankEvents([mismatch, match], context({ interests: ['Live Music'], coords: PARIS }));
    assert.equal(String(ranked[0].event.id), 'match');
  });

  it('explains why, in plain language', () => {
    const [top] = rankEvents(
      [makeEvent({ tags: ['Live Music'], latitude: 48.857, longitude: 2.353 })],
      context({ interests: ['Live Music'], coords: PARIS })
    );
    assert.ok(top.reasons.length > 0, 'every recommendation should carry a reason');
    assert.ok(top.reasons.some((r) => r.text === 'Because you like Live Music'));
  });

  it('never returns a negative score', () => {
    const grim = makeEvent({ tags: ['Outdoor'], startsAt: hoursFromNow(-5), cost: 500 });
    const [scored] = rankEvents([grim], context({ weatherFor: () => ({ sky: 'rain', temperature: 2, daysAhead: 0 }) }));
    assert.ok(scored.score >= 0);
  });

  it('is deterministic — the same input ranks the same way twice', () => {
    const events = [makeEvent({ id: 'a', tags: ['X'] }), makeEvent({ id: 'b', tags: ['Y'] })];
    const ctx = context({ interests: ['X'] });
    const first = rankEvents(events, ctx).map((r) => String(r.event.id));
    const second = rankEvents(events, ctx).map((r) => String(r.event.id));
    assert.deepEqual(first, second);
  });

  it('still ranks sensibly with an empty profile (the cold-start case)', () => {
    const soon = makeEvent({ id: 'soon', startsAt: hoursFromNow(30), attendees: 7, maxAttendees: 10 });
    const distantFuture = makeEvent({ id: 'later', startsAt: hoursFromNow(24 * 45) });
    const ranked = rankEvents([distantFuture, soon], context());
    assert.equal(String(ranked[0].event.id), 'soon');
  });
});

describe('scoreEvent', () => {
  it('caps reasons so a card is not overwhelmed', () => {
    const scored = scoreEvent(
      makeEvent({ tags: ['Live Music'], latitude: 48.857, longitude: 2.353, cost: 0, attendees: 7, maxAttendees: 10 }),
      context({ interests: ['Live Music'], coords: PARIS })
    );
    assert.ok(scored.reasons.length <= 3);
  });
});
