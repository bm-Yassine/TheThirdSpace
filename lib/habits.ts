import type { Event } from './types';

/**
 * What someone's own taps say about their taste.
 *
 * Joining, saving and opening count for a kind of activity; being shown one
 * again and again without a tap counts, very slightly, against it. Old habits
 * fade. Worked out on the person's own device from their own record
 * (lib/signals), so it only ever changes the order of their own feed.
 */
export type SignalAction = 'impression' | 'open' | 'favorite' | 'unfavorite' | 'join' | 'leave';

export type SignalRow = {
  eventId: string;
  action: SignalAction;
  at: number;
  /** What it was, so that it can be learned from after it is over. */
  type?: string;
  tags?: string[];
};

export type Habits = {
  /** Kinds and tags, lowercased: -1 for never bothers, 1 for always goes. */
  lean: ReadonlyMap<string, number>;
  /** On how many days each activity has been shown and left alone. */
  passed: ReadonlyMap<string, number>;
  /** Activities they have opened, saved or joined. */
  tapped: ReadonlySet<string>;
};

export const NO_HABITS: Habits = { lean: new Map(), passed: new Map(), tapped: new Set() };

const WORTH: Record<SignalAction, number> = {
  join: 1,
  favorite: 0.8,
  open: 0.4,
  unfavorite: -0.8,
  leave: -1,
  impression: 0,
};

/** The feed moves by itself, so letting something go by says very little. */
const PASSED = -0.05;
const MOST_PASSED = -0.5;
const HALF_LIFE_DAYS = 30;
const DAY = 86_400_000;

const key = (value: string) => value.trim().toLowerCase();

export const habitsFrom = (rows: SignalRow[], now: Date): Habits => {
  const events = new Map<string, { worth: number; tapped: boolean; days: Set<number>; last: number; about: string[] }>();
  for (const row of rows) {
    const known = events.get(row.eventId) ?? { worth: 0, tapped: false, days: new Set<number>(), last: 0, about: [] };
    // Opening something five times is not five times the interest.
    if (row.action !== 'open' || !known.tapped) known.worth += WORTH[row.action];
    if (row.action === 'impression') known.days.add(Math.floor(row.at / DAY));
    else known.tapped = true;
    known.last = Math.max(known.last, row.at);
    const about = [row.type ?? '', ...(row.tags ?? [])].map(key).filter(Boolean);
    if (about.length) known.about = [...new Set(about)];
    events.set(row.eventId, known);
  }

  const liked = new Map<string, number>();
  const ignored = new Map<string, number>();
  const passed = new Map<string, number>();
  for (const [id, { worth, tapped, days, last, about }] of events) {
    const fade = 0.5 ** (Math.max(0, now.getTime() - last) / DAY / HALF_LIFE_DAYS);
    if (!tapped) passed.set(id, days.size);
    for (const about_ of about) {
      if (tapped) liked.set(about_, (liked.get(about_) ?? 0) + worth * fade);
      else ignored.set(about_, Math.max(MOST_PASSED, (ignored.get(about_) ?? 0) + PASSED * fade));
    }
  }

  // One join is a hint; three are a habit.
  const lean = new Map<string, number>();
  for (const about of new Set([...liked.keys(), ...ignored.keys()])) {
    lean.set(about, Math.tanh(((liked.get(about) ?? 0) + (ignored.get(about) ?? 0)) / 2));
  }
  return { lean, passed, tapped: new Set([...events].filter(([, { tapped }]) => tapped).map(([id]) => id)) };
};

/** How much this is like what they usually go for: 0 to 1, and 0.5 for no idea. */
export const habitScore = (event: Pick<Event, 'type' | 'tags'>, habits: Habits = NO_HABITS): number => {
  const byType = habits.lean.get(key(event.type || '')) ?? 0;
  const byTag = (event.tags || [])
    .map((tag) => habits.lean.get(key(tag)) ?? 0)
    .reduce((strongest, value) => (Math.abs(value) > Math.abs(strongest) ? value : strongest), 0);
  return 0.5 + 0.5 * (0.6 * byType + 0.4 * byTag);
};
