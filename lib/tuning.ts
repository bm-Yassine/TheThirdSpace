import { FEATURE_KEYS, type FeatureVector } from './recommend';
import type { Choice } from './trends';

/**
 * Learns, a little, how much each part of the ranking should count.
 *
 * For each person: how did the activities they joined or saved differ from the
 * ones they were shown and left? If people keep picking what suits the weather,
 * weather counts for more, for everyone. Every person has one vote, few people
 * move it very little, and it never goes further than a quarter either way.
 */
export type Shown = { uid: string; eventId: string; at: number; features: Record<string, unknown> };

export const FURTHEST = 0.25;
const FEWEST_PEOPLE = 5;
const HALFWAY = 20;

/**
 * Not how near it was: that would say where someone is, so it never leaves their
 * device. Not trends or novelty either, which are made of the same taps.
 */
const LEARNED = FEATURE_KEYS.filter((key) => !['proximity', 'trend', 'novelty'].includes(key));

type Row = Record<string, number>;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const average = (rows: Row[]): Row => Object.fromEntries(LEARNED.map((key) => [key, mean(rows.map((row) => row[key]))]));

/** Written by people's own devices, so anything that is not 0 to 1 is thrown out. */
const readable = (features: Record<string, unknown>): Row | null => {
  const row = Object.fromEntries(LEARNED.map((key) => [key, features?.[key]]));
  return Object.values(row).every((value) => typeof value === 'number' && value >= 0 && value <= 1) ? (row as Row) : null;
};

export const tune = (shown: Shown[], picks: Choice[]): Partial<FeatureVector> => {
  const pickedAt = new Map(picks.map(({ uid, eventId, at }) => [`${uid} ${eventId}`, at]));
  const people = new Map<string, Map<string, Row[]>>();
  for (const { uid, eventId, at, features } of shown) {
    const row = readable(features);
    // What it looked like after joining says nothing about why.
    if (!row || at > (pickedAt.get(`${uid} ${eventId}`) ?? Infinity)) continue;
    const events = people.get(uid) ?? new Map<string, Row[]>();
    events.set(eventId, [...(events.get(eventId) ?? []), row]);
    people.set(uid, events);
  }

  const votes: Row[] = [];
  for (const [uid, events] of people) {
    const rows = [...events].map(([id, seen]) => ({ picked: pickedAt.has(`${uid} ${id}`), row: average(seen) }));
    const [picked, left] = [true, false].map((which) => rows.filter((item) => item.picked === which).map((item) => item.row));
    if (!picked.length || left.length < 3) continue;
    const [liked, passed] = [average(picked), average(left)];
    votes.push(Object.fromEntries(LEARNED.map((key) => [key, liked[key] - passed[key]])));
  }
  if (votes.length < FEWEST_PEOPLE) return {};

  const difference = average(votes);
  // Against each other: what people pick scores higher on nearly everything.
  const usual = mean(Object.values(difference));
  const trust = votes.length / (votes.length + HALFWAY);
  return Object.fromEntries(
    LEARNED.map((key) => {
      const push = Math.max(-1, Math.min(1, 2 * (difference[key] - usual)));
      return [key, Math.round((1 + FURTHEST * push * trust) * 1000) / 1000];
    })
  );
};
