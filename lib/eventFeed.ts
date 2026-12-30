import { dataService } from '../Backend/firebase';
import { byStartAscending, isUpcoming } from './eventTime';
import { withTimeout } from './async';
import type { Event } from './types';

const CACHE_TTL_MS = 2 * 60 * 1000;

let cachedEvents: Event[] | null = null;
let cachedAt = 0;

const normalizeEvent = (event: any): Event => ({
  ...event,
  organizer: {
    uid: event.organizer?.uid || event.createdBy,
    name: event.organizer?.name || 'Someone',
    photoURL: event.organizer?.photoURL || null,
  },
});

/**
 * The feed only ever shows activities you can still go to, soonest first.
 * Finished ones stay reachable by id (history, ratings) but are never scrolled
 * past. Anything that is not plainly active is left out: cancelled by its host,
 * or taken down.
 */
const prepareFeed = (events: Event[], maxItems: number) =>
  events
    .filter((event) => (event.status ?? 'active') === 'active')
    .filter((event) => {
      const organizerUid = (event as any).createdBy || event.organizer?.uid;
      return !organizerUid || !(blockedUserIds.has(organizerUid) || hiddenHosts.has(organizerUid));
    })
    .filter((event) => isUpcoming(event))
    .sort(byStartAscending)
    .slice(0, maxItems);

export const getCachedEventFeed = () => cachedEvents;

export const invalidateEventFeedCache = () => {
  cachedEvents = null;
  cachedAt = 0;
};

export const upsertCachedEvent = (event: Event, options?: { maxItems?: number }) => {
  const maxItems = options?.maxItems ?? 30;
  const normalizedEvent = normalizeEvent(event);
  const existing = cachedEvents || [];
  const withoutCurrent = existing.filter(
    (item) => String(item.id) !== String(normalizedEvent.id)
  );

  cachedEvents = [normalizedEvent, ...withoutCurrent].sort(byStartAscending).slice(0, maxItems);
  cachedAt = Date.now();
};

/**
 * Whose activities to leave out: people the viewer has blocked, and people who
 * have blocked them. Held here so no screen has to fetch either list again.
 */
let blockedUserIds = new Set<string>();
let hiddenHosts = new Set<string>();
const listeners = new Set<() => void>();

/** Runs whenever either list changes. Returns how to stop. */
export const onHostsHidden = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The cached feed was built before the change, so it has to be rebuilt. */
const rebuildIfChanged = (before: Set<string>, after: Set<string>) => {
  if (before.size === after.size && [...before].every((id) => after.has(id))) return;
  invalidateEventFeedCache();
  listeners.forEach((listener) => listener());
};

export const setBlockedUserIds = (ids: string[]) => {
  const before = blockedUserIds;
  blockedUserIds = new Set(ids);
  rebuildIfChanged(before, blockedUserIds);
};

export const setHiddenHosts = (ids: string[]) => {
  const before = hiddenHosts;
  hiddenHosts = new Set(ids);
  rebuildIfChanged(before, hiddenHosts);
};

/** Whether the viewer has blocked this person. */
export const isBlocked = (uid: string) => blockedUserIds.has(uid);

/** Whether this person has blocked the viewer. */
export const isHiddenHost = (uid: string) => hiddenHosts.has(uid);

/** Set when the last fetch failed, so screens can show a retry instead of an empty feed. */
let lastError: Error | null = null;

export const getEventFeedError = () => lastError;

export async function preloadEventFeed(
  options?: { force?: boolean; limit?: number; maxItems?: number }
): Promise<Event[]> {
  const force = options?.force ?? false;
  const limit = options?.limit ?? 60;
  const maxItems = options?.maxItems ?? 60;

  const isFresh = cachedEvents && Date.now() - cachedAt < CACHE_TTL_MS;
  if (!force && isFresh && cachedEvents) {
    return cachedEvents;
  }

  try {
    const fetchedEvents = (await withTimeout(dataService.getUpcomingEvents(limit))) as Event[];
    const normalized = fetchedEvents.map(normalizeEvent);
    const combined = prepareFeed(normalized, maxItems);
    cachedEvents = combined;
    cachedAt = Date.now();
    lastError = null;
    return combined;
  } catch (error) {
    lastError = error instanceof Error ? error : new Error('Could not load events');
    if (cachedEvents) return cachedEvents;

    // Not cached: the next screen that asks should try again, not be told the
    // city is empty for the next two minutes.
    return [];
  }
}
