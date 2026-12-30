import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { FEATURE_KEYS, rankEvents, WEIGHTS } from '../recommend';
import { groupsOf, trendsFrom, trendScore, type Choice, type Person, type Trends } from '../trends';
import { FURTHEST, tune, type Shown } from '../tuning';
import type { Event } from '../types';

const NOW = new Date('2027-01-08T10:00:00Z');
const DAY = 86_400_000;
const activity = (id: string, type: string, tags: string[] = [], inDays = 2, createdBy = 'host') =>
  ({ id, title: id, type, tags, createdBy, startsAt: new Date(NOW.getTime() + inDays * DAY).toISOString(), organizer: { name: 'A' } }) as Event;
const EVENTS = [activity('gig', 'Music'), activity('dinner', 'Food & Drink'), activity('last gig', 'Music', [], -3)];
const byId = new Map(EVENTS.map((event) => [String(event.id), event]));
const joins = (eventId: string, ...uids: string[]): Choice[] => uids.map((uid) => ({ uid, eventId, at: NOW.getTime() - DAY, worth: 1 }));
const crowd = (count: number, name = 'p') => Array.from({ length: count }, (_, n) => `${name}${n}`);
const trends = (picks: Choice[], people: Record<string, Person> = {}, events = byId): Trends =>
  ({ ...trendsFrom(picks, events, new Map(Object.entries(people)), NOW), weights: {} });

describe('what is popular', () => {
  it('says nothing about fewer than three people', () => {
    assert.deepEqual(trends(joins('gig', 'a', 'b')).everyone, { events: {}, kinds: {} });
    assert.ok(trends(joins('gig', 'a', 'b', 'c')).everyone.events.gig > 0);
  });

  it('counts each person once, however much they do', () => {
    assert.deepEqual(trends(joins('gig', 'a', 'a', 'a', 'a')).everyone.events, {});
    const [once, often] = [joins('gig', 'a', 'b', 'c'), joins('gig', 'a', 'a', 'a', 'b', 'c')].map((picks) => trends(picks).everyone);
    assert.deepEqual(once, often);
  });

  it('leaves out hosts wanting their own', () => {
    assert.deepEqual(trends(joins('gig', 'a', 'b', 'host')).everyone.events, {});
  });

  it('gets warmer with more people, and cools with time', () => {
    const [few, many] = [3, 30].map((count) => trends(joins('gig', ...crowd(count))).everyone.events.gig);
    assert.ok(few < many && many <= 1);
    const old = joins('gig', ...crowd(30)).map((pick) => ({ ...pick, at: NOW.getTime() - 25 * DAY }));
    assert.ok(trends(old).everyone.events.gig < many);
  });

  it('learns kinds from what is over, and does not recommend it', () => {
    const { everyone } = trends(joins('last gig', ...crowd(5)));
    assert.deepEqual(everyone.events, {});
    assert.ok(everyone.kinds.music > 0);
  });

  it('publishes no name, and no word a host made up', () => {
    const events = new Map([['odd', activity('odd', 'Music', ['Call 0600 now'])]]);
    const told = JSON.stringify(trends(joins('odd', ...crowd(9, 'someone')), {}, events));
    assert.ok(!told.includes('someone') && !told.toLowerCase().includes('0600'));
  });
});

describe('people alike', () => {
  const foodies = Object.fromEntries(crowd(6, 'f').map((uid) => [uid, { interests: ['Food & Drink'], personality: { crowd: -1 as const } }]));
  const popular = trends(joins('dinner', ...crowd(6, 'f')), foodies);

  it('are grouped by what they like and how they go out', () => {
    assert.deepEqual(groupsOf({ interests: ['Food & Drink', 'Nonsense'], personality: { crowd: -1 } }), ['food', 'crowd:-1']);
  });

  it('count for more than everyone does', () => {
    const [alike, other] = [{ interests: ['Food & Drink'] }, { interests: ['Sports'] }].map((person) => trendScore(EVENTS[1], popular, person));
    assert.ok(alike.score > other.score && other.score > 0);
    assert.equal(alike.reason, 'Popular with people like you');
    assert.equal(other.reason, 'Popular right now');
  });

  it('can move two even activities, and not somebody’s own taste', () => {
    const first = (interests: string[]) => rankEvents(EVENTS.slice(0, 2), { interests, coords: null, now: NOW, trends: popular })[0].event.id;
    assert.equal(first([]), 'dinner');
    assert.equal(first(['Music']), 'gig');
  });
});

describe('how much each part counts', () => {
  const plain = Object.fromEntries(FEATURE_KEYS.map((key) => [key, 0.5]));
  /** Everyone picks the one with the best weather out of four. */
  const seen = (uid: string, changes: object = {}): Shown[] =>
    [1, 0.3, 0.3, 0.3].map((weather, n) => ({ uid, eventId: `e${n}`, at: 1, features: { ...plain, weather, ...changes } }));
  const picksOf = (uids: string[]) => uids.map((uid) => ({ uid, eventId: 'e0', at: 2, worth: 1 }));
  const learn = (count: number) => tune(crowd(count).flatMap((uid) => seen(uid)), picksOf(crowd(count)));

  it('stays as it is with only a few people', () => {
    assert.deepEqual(learn(4), {});
  });

  it('moves towards what people pick by, a little, and more with more of them', () => {
    const [some, many] = [learn(6), learn(400)];
    assert.ok(some.weather! > 1 && many.weather! > some.weather!);
    assert.ok(many.interest! < 1);
    Object.values(many).forEach((value) => assert.ok(Math.abs(value - 1) <= FURTHEST));
  });

  it('gives everyone one vote', () => {
    const loud = tune([...crowd(6).flatMap((uid) => seen(uid)), ...Array.from({ length: 50 }, () => seen('p0')).flat()], picksOf(crowd(6)));
    assert.deepEqual(loud, learn(6));
  });

  it('never learns from how near something was, or from numbers that make no sense', () => {
    assert.equal('proximity' in learn(50), false);
    for (const weather of [1e9, -1, NaN, '1', null]) {
      assert.deepEqual(tune(crowd(9).flatMap((uid) => seen(uid, { weather })), picksOf(crowd(9))), {});
    }
  });

  it('is held to a quarter in the feed too, whatever is published', () => {
    const at = (weather: number) => rankEvents([EVENTS[0]], { interests: [], coords: null, now: NOW, trends: { ...trends([]), weights: { weather } } })[0].score;
    assert.equal(at(99), at(1 + FURTHEST));
    assert.ok(Math.abs(at(1.25) - at(1) - WEIGHTS.weather * 0.25 * 0.5) < 1e-9);
  });
});
