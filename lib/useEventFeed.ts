import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { getCachedEventFeed, getEventFeedError, isBlocked, isHiddenHost, onHostsHidden, preloadEventFeed } from './eventFeed';
import type { Event } from './types';

/** What is coming up: from the cache at once, then fresh. */
export function useEventFeed() {
  const [events, setEvents] = useState<Event[]>(() => getCachedEventFeed() ?? []);
  const [loading, setLoading] = useState(() => !getCachedEventFeed()?.length);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (force: boolean) => {
    const next = await preloadEventFeed({ force });
    setEvents(next);
    setFailed(!!getEventFeedError());
    setLoading(false);
  }, []);

  useEffect(() => {
    load(false);
    return onHostsHidden(() => load(false));
  }, [load]);

  const retry = useCallback(() => {
    setLoading(true);
    load(true);
  }, [load]);

  return { events, loading, failed, retry };
}

/** Whether to treat this person, and what they host, as not there. */
export const useIsHidden = (uid: string): boolean =>
  useSyncExternalStore(onHostsHidden, () => isHiddenHost(uid), () => false);

/** Whether you have blocked this person. */
export const useIsBlocked = (uid: string): boolean =>
  useSyncExternalStore(onHostsHidden, () => isBlocked(uid), () => false);
