import { getEventStart } from './eventTime';
import { distanceToEvent, formatDistance, type Coords } from './geo';
import { habitScore, type Habits } from './habits';
import { personalityScore, type Personality } from './personality';
import { trendScore, type Trends } from './trends';
import type { Event } from './types';
import { weatherReason, weatherScore, type Weather } from './weather';

/**
 * Ranking for the Discover feed.
 *
 * A transparent weighted scorer, not a trained model: a new city has neither the
 * people nor the activities to train one. What is personal comes from what
 * someone says (interests, how they like to go out), what they do (lib/habits:
 * what they open, save and join), and where and when. A little comes from
 * everyone: what is popular, most of all among people like them (lib/trends).
 * It also gives a reason for every activity, which a black box cannot.
 *
 * The weights below were chosen by hand. What people go on to join and save
 * moves them, by a quarter at the most (lib/tuning).
 */

export type RecommendContext = {
  interests: string[];
  coords: Coords | null;
  now: Date;
  /** Tags from events the user has already joined — revealed preference. */
  affinityTags?: string[];
  /** What they have actually paid before, for judging price fit. */
  typicalSpend?: number;
  /** What their own taps say, and what they have already let go by. */
  habits?: Habits;
  /** What everyone has been joining and saving. */
  trends?: Trends | null;
  /** What people say about the host, when anyone has. */
  ratingOf?: (event: Event) => { averageStars: number; ratingCount: number } | null;
  /** Theirs already: hosting it, going, or waiting to hear. Goes last. */
  settled?: (event: Event) => boolean;
  /** How they like to go out, from onboarding. */
  personality?: Personality | null;
  /** Kinds of activity they have been to, lowercased. */
  pastTypes?: ReadonlySet<string>;
  /** The forecast for an activity's time and place, when there is one. */
  weatherFor?: (event: Event) => Weather | null;
  /** How many people going they have been to something with before. */
  familiarCount?: (event: Event) => number;
};

export type ReasonKind =
  | 'people'
  | 'interest'
  | 'habit'
  | 'trend'
  | 'personality'
  | 'weather'
  | 'near'
  | 'soon'
  | 'filling'
  | 'rated'
  | 'free';

export type Reason = { kind: ReasonKind; text: string };

/** The per-signal values behind a score, each 0..1. */
export type FeatureVector = {
  interest: number;
  habit: number;
  trend: number;
  proximity: number;
  timing: number;
  socialProof: number;
  reputation: number;
  priceFit: number;
  novelty: number;
  personality: number;
  weather: number;
  familiar: number;
};

export const FEATURE_KEYS: (keyof FeatureVector)[] = [
  'interest',
  'habit',
  'trend',
  'proximity',
  'timing',
  'socialProof',
  'reputation',
  'priceFit',
  'novelty',
  'personality',
  'weather',
  'familiar',
];

export type ScoredEvent = {
  event: Event;
  score: number;
  /** Why it is here, most telling first. */
  reasons: Reason[];
  /**
   * The raw signal values. Logged with each impression so the weights can
   * eventually be fitted against real outcomes — a single composite score
   * carries no information about which signal earned it, so without this the
   * weights could never be anything but guesses.
   */
  features: FeatureVector;
};

/** Each signal returns 0..1; weights are relative, not probabilities. */
export const WEIGHTS: Readonly<FeatureVector> = {
  interest: 3.0,
  // Neutral in the middle, so at most two up or two down.
  habit: 4.0,
  proximity: 2.2,
  timing: 1.6,
  socialProof: 1.2,
  reputation: 0.9,
  priceFit: 0.7,
  novelty: 1.2,
  trend: 1.0,
  personality: 1.8,
  weather: 1.5,
  familiar: 1.4,
};

/** What people's choices have made of a weight. Held to a quarter here too, whatever was published. */
const learned = (trends: Trends | null | undefined, key: keyof FeatureVector) =>
  Math.max(0.75, Math.min(1.25, trends?.weights?.[key] ?? 1));

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const normalise = (value: string) => value.trim().toLowerCase();

/**
 * Overlap between what someone says they like and what the event is about.
 * Divided by the smaller set so a heavily tagged event does not dominate
 * simply by listing more tags.
 */
export const interestScore = (event: Event, interests: string[], affinity: string[] = []) => {
  // Keep the original casing: the matched tag is shown back to the user as
  // "Matches your interest in Live Music", and a lowercased tag reads as a bug.
  const eventTags = [...(event.tags || []), event.type]
    .filter(Boolean)
    .map((t) => ({ label: String(t), key: normalise(String(t)) }));

  if (eventTags.length === 0) return { score: 0, matched: [] as string[] };

  const stated = new Set(interests.map(normalise));
  // Revealed preference counts, but less than a stated interest.
  const revealed = new Set(affinity.map(normalise));

  const matchedStated: string[] = [];
  const matchedRevealed: string[] = [];

  const seen = new Set<string>();
  eventTags.forEach(({ label, key }) => {
    if (seen.has(key)) return;
    seen.add(key);
    if (stated.has(key)) matchedStated.push(label);
    else if (revealed.has(key)) matchedRevealed.push(label);
  });

  const denominator = Math.max(1, Math.min(stated.size + revealed.size, seen.size));
  const raw = (matchedStated.length + 0.6 * matchedRevealed.length) / denominator;

  return { score: clamp01(raw), matched: [...matchedStated, ...matchedRevealed] };
};

/**
 * Closeness, decaying with distance.
 * A 3 km half-life: things in the same neighbourhood score high, things across
 * the city still register, things in another city effectively do not.
 */
export const proximityScore = (event: Event, coords: Coords | null) => {
  const km = distanceToEvent(coords, event);
  // Unknown distance is neutral rather than penalised — an event without
  // coordinates is not necessarily far away.
  if (km === null) return { score: 0.45, km: null as number | null };
  return { score: clamp01(Math.exp(-km / 3)), km };
};

/**
 * How well the timing sits.
 *
 * Peaks a couple of days out: tonight is often too late to plan for, and a
 * month away is not a decision anyone makes from a feed. Events already
 * started score zero.
 */
export const timingScore = (event: Event, now: Date) => {
  const start = getEventStart(event);
  if (!start) return 0.4;

  const hours = (start.getTime() - now.getTime()) / 3_600_000;
  if (hours < 0) return 0;
  if (hours < 4) return 0.55;
  if (hours <= 72) return 1;
  if (hours <= 168) return 0.8;
  if (hours <= 336) return 0.55;
  return 0.3;
};

/**
 * Social proof, peaked rather than monotonic.
 * An empty event reads as risky and a full one cannot be joined; the pull is
 * strongest when it is clearly happening but there is still room.
 */
export const socialProofScore = (event: Event) => {
  const going = Number(event.attendees || 0);
  const capacity = Number(event.maxAttendees || 0);

  if (capacity <= 0) return clamp01(going / 12);

  const fill = going / capacity;
  if (fill >= 1) return 0.15;
  // Peak around 70% full.
  return clamp01(1 - Math.abs(fill - 0.7) / 0.7);
};

/** Organizer reputation, neutral when they have no ratings yet. */
export const reputationScore = (averageStars?: number, ratingCount?: number) => {
  if (!ratingCount || !averageStars) return 0.5;
  const confidence = Math.min(1, ratingCount / 5);
  return clamp01(0.5 + ((averageStars - 3) / 2) * confidence);
};

/** Free is easy; beyond roughly what someone usually spends, appetite drops. */
export const priceFitScore = (event: Event, typicalSpend = 15) => {
  const cost = Number(event.cost || 0);
  if (cost === 0) return 1;
  const reference = Math.max(typicalSpend, 5);
  return clamp01(1 - (cost - reference) / (reference * 3));
};

/** Shown on earlier days and left alone: it makes way for what is new, more each day. */
export const noveltyScore = (event: Event, habits?: Habits) =>
  1 / (1 + (habits?.passed.get(String(event.id)) ?? 0) / 2);

/** People you have met going is the strongest nudge there is; two is plenty. */
export const familiarScore = (count: number) => clamp01(count / 2);

const familiarReason = (count: number) =>
  count === 1 ? 'Someone you’ve met is going' : `${count} people you’ve met are going`;

export function scoreEvent(event: Event, context: RecommendContext): ScoredEvent {
  const interest = interestScore(event, context.interests, context.affinityTags);
  const proximity = proximityScore(event, context.coords);
  const timing = timingScore(event, context.now);
  const social = socialProofScore(event);
  const rating = context.ratingOf?.(event);
  const reputation = reputationScore(rating?.averageStars, rating?.ratingCount);
  const habit = habitScore(event, context.habits);
  const trend = trendScore(event, context.trends, { interests: context.interests, personality: context.personality });
  const price = priceFitScore(event, context.typicalSpend);
  const novelty = noveltyScore(event, context.habits);

  const personality = personalityScore(
    event,
    context.personality,
    context.now,
    context.pastTypes
  );
  const forecast = context.weatherFor?.(event) ?? null;
  const weather = weatherScore(event, forecast);
  const familiarCount = context.familiarCount?.(event) ?? 0;
  const familiar = familiarScore(familiarCount);

  const features: FeatureVector = {
    interest: interest.score,
    habit,
    trend: trend.score,
    proximity: proximity.score,
    timing,
    socialProof: social,
    reputation,
    priceFit: price,
    novelty,
    personality: personality.score,
    weather,
    familiar,
  };

  const score = FEATURE_KEYS.reduce((total, key) => total + WEIGHTS[key] * learned(context.trends, key) * features[key], 0);

  // Shown strongest first. Weather is worth a mention whichever way it cuts,
  // since it changes what someone brings even when it does not change whether
  // they go, so its place does not depend on how much it added.
  const skyLine = weatherReason(event, forecast);
  const candidates: { reason: Reason; strength: number }[] = [];
  const offer = (kind: ReasonKind, text: string | null | false, strength: number) => {
    if (text) candidates.push({ reason: { kind, text }, strength });
  };
  offer('people', familiarCount > 0 && familiarReason(familiarCount), 10);
  offer(
    'interest',
    interest.matched.length > 0 && `Because you like ${interest.matched.slice(0, 2).join(' and ')}`,
    WEIGHTS.interest * interest.score
  );
  const another = !context.habits?.tapped.has(String(event.id));
  offer('habit', another && habit >= 0.62 && 'Like others you’ve picked', WEIGHTS.habit * habit);
  offer('trend', trend.reason, 1.3);
  offer('weather', skyLine, 1.7);
  offer('personality', personality.reason, WEIGHTS.personality * personality.score);
  offer(
    'near',
    proximity.km !== null && proximity.km < 5 && `${formatDistance(proximity.km)} away`,
    WEIGHTS.proximity * proximity.score
  );
  offer('filling', social > 0.7 && 'Filling up', WEIGHTS.socialProof * social);
  offer('soon', timing >= 1 && 'Happening soon', 0.9);
  offer('rated', reputation > 0.75 && 'Well-rated host', WEIGHTS.reputation * reputation);
  offer('free', Number(event.cost || 0) === 0 && 'Free', 0.5);

  const reasons = candidates
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 3)
    .map(({ reason }) => reason);

  return { event, score, reasons, features };
}

/** Ranks a feed, highest first, with what needs no recommending at the end. */
export function rankEvents(events: Event[], context: RecommendContext): ScoredEvent[] {
  const last = (event: Event) => Number(context.settled?.(event) ?? false);
  return events
    .map((event) => scoreEvent(event, context))
    .sort((a, b) => last(a.event) - last(b.event) || b.score - a.score);
}
