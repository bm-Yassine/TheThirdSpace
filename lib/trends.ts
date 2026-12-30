import { getEventStart } from './eventTime';
import { TRAITS, type Personality } from './personality';
import { ALL_TAGS, categoryByLabel } from './taxonomy';
import type { Event } from './types';

/**
 * What people have been joining and saving lately, and what people alike have.
 *
 * Added up once a day by the server (api/_trends), which is the only one that
 * may see everyone's saves, and published as totals: how warm something is, never
 * who. Somebody counts once for each thing however often they tap, their own
 * activities don't count, and nothing is said about fewer than three people.
 */
export type Heat = {
  /** By activity id, for those still to come: 0 to 1. */
  events: Record<string, number>;
  /** By type and tag, lowercased, so that something new can be warm too. */
  kinds: Record<string, number>;
};

export type Trends = {
  everyone: Heat;
  /** The same, among people who share an interest or a trait. See `groupsOf`. */
  groups: Record<string, Heat>;
  /** How much more or less each part of the ranking has turned out to matter. See lib/tuning. */
  weights: Record<string, number>;
};

/** Someone joined or saved something. */
export type Choice = { uid: string; eventId: string; at: number; worth: number };
export const WORTH = { joined: 1, saved: 0.8 };

export type Person = { interests?: string[]; personality?: Personality | null };

export const FEWEST = 3;
const HALF_LIFE_DAYS = 10;
/** With few people even the most popular thing is only lukewarm. */
const EARLY = 5;
const MOST_KEPT = 20;
const DAY = 86_400_000;

const KNOWN = new Set(ALL_TAGS.map((tag) => tag.toLowerCase()));
/** Only words from the app's own list: what a host made up is not for publishing. */
const kindsOf = (event: { type?: string; tags?: string[] }): string[] => [
  ...new Set([event.type ?? '', ...(event.tags ?? [])].map((kind) => kind.trim().toLowerCase()).filter((kind) => KNOWN.has(kind))),
];


/** The crowds someone belongs to: one for each interest, one for each trait. */
export const groupsOf = ({ interests, personality }: Person): string[] => [
  ...new Set([
    ...(interests ?? []).flatMap((interest) => categoryByLabel(interest)?.id ?? []),
    ...TRAITS.flatMap(({ id }) => (personality?.[id] ? [`${id}:${personality[id]}`] : [])),
  ]),
];

const heatOf = (picks: Choice[], events: ReadonlyMap<string, Event>, now: Date): Heat => {
  type Tally = Map<string, Map<string, number>>;
  const [byEvent, byKind]: Tally[] = [new Map(), new Map()];
  const add = (tally: Tally, what: string, who: string, worth: number) => {
    const people = tally.get(what) ?? new Map<string, number>();
    people.set(who, Math.max(people.get(who) ?? 0, worth));
    tally.set(what, people);
  };

  for (const { uid, eventId, at, worth } of picks) {
    const event = events.get(eventId);
    if (!event || event.createdBy === uid) continue;
    const faded = worth * 0.5 ** (Math.max(0, now.getTime() - at) / DAY / HALF_LIFE_DAYS);
    if ((getEventStart(event)?.getTime() ?? 0) > now.getTime()) add(byEvent, eventId, uid, faded);
    kindsOf(event).forEach((kind) => add(byKind, kind, uid, faded));
  }

  const settle = (tally: Tally): Record<string, number> => {
    const sums = [...tally]
      .filter(([, people]) => people.size >= FEWEST)
      .map(([what, people]) => [what, [...people.values()].reduce((sum, worth) => sum + worth, 0)] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MOST_KEPT);
    const most = sums[0]?.[1] ?? 0;
    return Object.fromEntries(sums.map(([what, sum]) => [what, Math.round((sum / (most + EARLY)) * 100) / 100]));
  };
  return { events: settle(byEvent), kinds: settle(byKind) };
};

export const trendsFrom = (
  picks: Choice[],
  events: ReadonlyMap<string, Event>,
  people: ReadonlyMap<string, Person>,
  now: Date
): Omit<Trends, 'weights'> => {
  const members = new Map<string, Choice[]>();
  for (const pick of picks) {
    for (const group of groupsOf(people.get(pick.uid) ?? {})) members.set(group, [...(members.get(group) ?? []), pick]);
  }
  const groups = [...members]
    .map(([group, theirs]) => [group, heatOf(theirs, events, now)] as const)
    .filter(([, heat]) => Object.keys(heat.events).length || Object.keys(heat.kinds).length);
  return { everyone: heatOf(picks, events, now), groups: Object.fromEntries(groups) };
};

/**
 * How warm an activity is for this person, 0 to 1. People like them count for
 * more than everyone does.
 */
export const trendScore = (
  event: Event,
  trends: Trends | null | undefined,
  person: Person
): { score: number; reason: string | null } => {
  if (!trends) return { score: 0, reason: null };
  const id = String(event.id);
  const warmth = (heat?: Heat) =>
    heat ? 0.6 * (heat.events[id] ?? 0) + 0.4 * Math.max(0, ...kindsOf(event).map((kind) => heat.kinds[kind] ?? 0)) : 0;

  const mine = groupsOf(person).map((group) => trends.groups[group]).filter(Boolean);
  const score = 0.4 * warmth(trends.everyone) + 0.6 * Math.max(0, ...mine.map(warmth));
  // Only said of the activity itself, not of its kind.
  const reason = mine.some((heat) => heat.events[id])
    ? 'Popular with people like you'
    : trends.everyone.events[id]
      ? 'Popular right now'
      : null;
  return { score, reason };
};
