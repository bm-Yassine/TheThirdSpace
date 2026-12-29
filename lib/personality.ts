import { getEventStart } from './eventTime';
import type { Event } from './types';

/**
 * How someone likes to go out.
 *
 * Four either-or questions, each answered with one tap and all optional.
 * Nothing is asked of hosts in return: every trait is matched against what an
 * activity already says about itself — how many people, what kind of thing, how
 * soon, and whether it is a kind you have been to before.
 */

export type Trait = 'crowd' | 'energy' | 'planning' | 'novelty';

/** -1 for the first answer, 1 for the second; absent when there is no lean. */
export type Personality = Partial<Record<Trait, -1 | 1>>;

export const TRAITS: {
  id: Trait;
  question: string;
  options: [
    { value: -1; label: string; hint: string },
    { value: 1; label: string; hint: string },
  ];
}[] = [
  {
    id: 'crowd',
    question: 'Who’s around you?',
    options: [
      { value: -1, label: 'A few people', hint: 'One table, one conversation' },
      { value: 1, label: 'A crowd', hint: 'The more the better' },
    ],
  },
  {
    id: 'energy',
    question: 'What’s the pace?',
    options: [
      { value: -1, label: 'Easy', hint: 'Slow, calm, unhurried' },
      { value: 1, label: 'Lively', hint: 'Loud, moving, late' },
    ],
  },
  {
    id: 'planning',
    question: 'When do you decide?',
    options: [
      { value: -1, label: 'On the day', hint: 'Tonight? Sure' },
      { value: 1, label: 'Ahead of time', hint: 'It’s in the calendar' },
    ],
  },
  {
    id: 'novelty',
    question: 'What pulls you in?',
    options: [
      { value: -1, label: 'What I know I like', hint: 'More of the good stuff' },
      { value: 1, label: 'Something new', hint: 'Never tried it, let’s go' },
    ],
  },
];

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

const ENERGY_BY_TYPE: Record<string, number> = {
  'health & wellness': -0.9,
  learning: -0.5,
  making: -0.5,
  'arts & culture': -0.4,
  technology: -0.1,
  'food & drink': -0.1,
  games: 0,
  volunteering: 0.1,
  outdoor: 0.2,
  social: 0.6,
  music: 0.8,
  sports: 0.9,
};

const ENERGY_BY_TAG: Record<string, number> = {
  meditation: -1,
  yoga: -0.8,
  'book club': -0.8,
  picnic: -0.5,
  walking: -0.4,
  coffee: -0.5,
  museum: -0.5,
  jazz: -0.1,
  climbing: 0.8,
  football: 1,
  running: 0.8,
  party: 1,
  dj: 1,
  nightlife: 1,
  concert: 0.9,
};

/**
 * Where an activity sits on each trait, -1 to 1, or null when it does not say.
 */
export const traitsOf = (
  event: Event,
  now: Date,
  pastTypes: ReadonlySet<string>
): Record<Trait, number | null> => {
  const capacity = Number(event.maxAttendees || 0);
  const start = getEventStart(event);
  const type = (event.type || '').trim().toLowerCase();

  // 6 people is intimate, 40 is a crowd, and it is ratios that feel different:
  // hence logarithmic.
  const crowd =
    capacity > 0 ? clamp((Math.log2(capacity) - Math.log2(15.5)) / Math.log2(40 / 15.5)) : null;

  const tagged = (event.tags || [])
    .map((tag) => ENERGY_BY_TAG[tag.trim().toLowerCase()])
    .filter((value): value is number => value !== undefined);
  const byType = ENERGY_BY_TYPE[type];
  const energy = tagged.length
    ? clamp(tagged.reduce((sum, value) => sum + value, 0) / tagged.length)
    : (byType ?? null);

  const hours = start ? (start.getTime() - now.getTime()) / 3_600_000 : null;
  const planning = hours === null || hours < 0 ? null : clamp((hours - 72) / 72);

  // With no history there is no such thing as familiar.
  const novelty = !type || pastTypes.size === 0 ? null : pastTypes.has(type) ? -1 : 1;

  return { crowd, energy, planning, novelty };
};

const FITS: Record<Trait, [string, string]> = {
  crowd: ['A small group, how you like it', 'A big crowd, how you like it'],
  energy: ['Your kind of easy pace', 'Your kind of energy'],
  planning: ['Soon enough to decide now', 'Time to plan around it'],
  novelty: ['A kind you keep going back to', 'Something you haven’t tried'],
};

/**
 * How well an activity suits someone, 0 to 1, and the trait that fits best.
 *
 * Neutral at 0.5 for anyone who skipped the questions, so having no answers
 * never counts for or against anything.
 */
export const personalityScore = (
  event: Event,
  personality: Personality | null | undefined,
  now: Date,
  pastTypes: ReadonlySet<string> = new Set()
): { score: number; reason: string | null } => {
  const place = traitsOf(event, now, pastTypes);
  let total = 0;
  let counted = 0;
  let best: { fit: number; reason: string } | null = null;

  for (const { id } of TRAITS) {
    const wanted = personality?.[id];
    const actual = place[id];
    if (!wanted || actual === null) continue;

    const fit = 1 - Math.abs(wanted - actual) / 2;
    total += fit;
    counted += 1;
    if (fit >= 0.8 && (!best || fit > best.fit)) {
      best = { fit, reason: FITS[id][wanted === -1 ? 0 : 1] };
    }
  }

  return { score: counted ? total / counted : 0.5, reason: best?.reason ?? null };
};
