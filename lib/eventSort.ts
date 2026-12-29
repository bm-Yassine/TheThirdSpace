import { getEventStart } from './eventTime';
import { distanceToEvent, type Coords } from './geo';
import type { Event } from './types';

/**
 * The orders someone can put the Cards view in.
 *
 * Cards is theirs to arrange; only the Activity view decides for them (see
 * lib/recommend). Ties fall back to whichever is sooner, so every order is
 * stable and none looks shuffled.
 */
export type SortKey = 'soonest' | 'nearest' | 'cheapest' | 'popular';

export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'soonest', label: 'Soonest' },
  { key: 'nearest', label: 'Nearest' },
  { key: 'cheapest', label: 'Price' },
  { key: 'popular', label: 'Popular' },
];

const startOf = (event: Event) => getEventStart(event)?.getTime() ?? Number.POSITIVE_INFINITY;

const isFull = (event: Event) =>
  Number(event.maxAttendees || 0) > 0 && Number(event.attendees || 0) >= Number(event.maxAttendees);

export const sortEvents = (events: Event[], key: SortKey, from: Coords | null): Event[] => {
  const measure: Record<SortKey, (event: Event) => number> = {
    soonest: startOf,
    // An unlisted place is not necessarily far, but it cannot be called near.
    nearest: (event) => distanceToEvent(from, event) ?? Number.POSITIVE_INFINITY,
    cheapest: (event) => Number(event.cost || 0),
    // By people going; something already full is no use at the top.
    popular: (event) => (isFull(event) ? 1 : -Number(event.attendees || 0)),
  };
  const by = measure[key];

  return [...events].sort((a, b) => {
    const [left, right] = [by(a), by(b)];
    // Two infinities subtract to NaN, which would leave the order undefined.
    return left === right ? startOf(a) - startOf(b) || 0 : left < right ? -1 : 1;
  });
};
