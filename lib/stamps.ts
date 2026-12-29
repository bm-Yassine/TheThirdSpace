import type { IconName } from '../components/glyphs';
import type { Hue } from '../constants/design';
import { getEventStart } from './eventTime';
import type { Event } from './types';
import { isOutdoors } from './weather';

/**
 * What someone has earned by turning up.
 *
 * A level that grows with every activity, and stamps for firsts and
 * milestones. Both are worked out from what they went to and hosted — lists
 * only the server writes — so there is nothing stored to tamper with, and
 * nothing that can be lost by staying in for a week.
 */

export type LevelName = 'Newcomer' | 'Regular' | 'Local' | 'Pillar';

const LEVELS: { name: LevelName; from: number }[] = [
  { name: 'Newcomer', from: 0 },
  { name: 'Regular', from: 3 },
  { name: 'Local', from: 10 },
  { name: 'Pillar', from: 25 },
];

export type History = {
  /** Finished activities they had a place at. */
  attended: Event[];
  /** Finished activities they put on. */
  hosted: Event[];
  ratingCount: number;
};

export type Level = {
  name: LevelName;
  /** 0 to 1 towards the next level; full at the last. */
  progress: number;
  next: LevelName | null;
  /** How many more activities the next level takes. */
  remaining: number;
};

/** Hosting only counts if somebody came. It counts double: it makes the evening. */
const heldFor = (event: Event) => Number(event.attendees || 0) > 0;

export const levelOf = ({ attended, hosted }: Pick<History, 'attended' | 'hosted'>): Level => {
  const points = attended.length + 2 * hosted.filter(heldFor).length;
  let index = 0;
  LEVELS.forEach((level, position) => {
    if (points >= level.from) index = position;
  });

  const next = LEVELS[index + 1];
  if (!next) return { name: LEVELS[index].name, progress: 1, next: null, remaining: 0 };
  return {
    name: LEVELS[index].name,
    progress: (points - LEVELS[index].from) / (next.from - LEVELS[index].from),
    next: next.name,
    remaining: next.from - points,
  };
};

export type Stamp = {
  id: string;
  label: string;
  /** What it takes, or took. */
  how: string;
  icon: IconName;
  hue: Hue;
  have: number;
  need: number;
  earned: boolean;
};

type Rule = Omit<Stamp, 'have' | 'earned'> & { count: (history: History) => number };

const kindOf = (event: Event) => (event.type || '').trim().toLowerCase();
const hourOf = (event: Event) => getEventStart(event)?.getHours() ?? 12;

const RULES: Rule[] = [
  { id: 'first', label: 'First one', how: 'Go to your first activity', icon: 'door', hue: 'mint', need: 1, count: (h) => h.attended.length },
  { id: 'curious', label: 'Curious', how: 'Try three different kinds of activity', icon: 'compass', hue: 'indigo', need: 3, count: (h) => new Set(h.attended.map(kindOf).filter(Boolean)).size },
  { id: 'host', label: 'Open door', how: 'Host something people come to', icon: 'sparkle', hue: 'coral', need: 1, count: (h) => h.hosted.filter(heldFor).length },
  { id: 'five', label: 'Five in', how: 'Go to five activities', icon: 'ticket', hue: 'mint', need: 5, count: (h) => h.attended.length },
  { id: 'early', label: 'Early bird', how: 'Go to something before ten in the morning', icon: 'sunrise', hue: 'gold', need: 1, count: (h) => h.attended.filter((e) => hourOf(e) >= 4 && hourOf(e) < 10).length },
  { id: 'late', label: 'Night owl', how: 'Go to something that starts at nine or later', icon: 'moon', hue: 'indigo', need: 1, count: (h) => h.attended.filter((e) => hourOf(e) >= 21 || hourOf(e) < 4).length },
  { id: 'air', label: 'Fresh air', how: 'Go to three activities outdoors', icon: 'outdoor', hue: 'mint', need: 3, count: (h) => h.attended.filter(isOutdoors).length },
  { id: 'hands', label: 'Good hands', how: 'Lend a hand at something', icon: 'helping', hue: 'coral', need: 1, count: (h) => h.attended.filter((e) => kindOf(e) === 'volunteering').length },
  { id: 'liked', label: 'Well liked', how: 'Have five people say something nice', icon: 'heart', hue: 'coral', need: 5, count: (h) => h.ratingCount },
  { id: 'ten', label: 'Ten in', how: 'Go to ten activities', icon: 'medal', hue: 'gold', need: 10, count: (h) => h.attended.length },
  { id: 'house', label: 'Full house', how: 'Host five activities', icon: 'people', hue: 'indigo', need: 5, count: (h) => h.hosted.filter(heldFor).length },
  { id: 'pillar', label: 'Twenty-five', how: 'Go to twenty-five activities', icon: 'crown', hue: 'gold', need: 25, count: (h) => h.attended.length },
];

/** Every stamp, earned ones first; the rest nearest to done first. */
export const stampsFor = (history: History): Stamp[] =>
  RULES.map(({ count, ...rule }) => {
    const have = Math.min(count(history), rule.need);
    return { ...rule, have, earned: have >= rule.need };
  }).sort(
    (a, b) => Number(b.earned) - Number(a.earned) || (a.earned ? 0 : b.have / b.need - a.have / a.need)
  );

/** Stamps this activity completes, for the moment right after it. */
export const newlyEarned = (before: History, after: History): Stamp[] => {
  const had = new Set(stampsFor(before).filter((stamp) => stamp.earned).map((stamp) => stamp.id));
  return stampsFor(after).filter((stamp) => stamp.earned && !had.has(stamp.id));
};
