import { useCallback, useEffect, useState } from 'react';

import { getCachedEventFeed, getEventFeedError, preloadEventFeed } from './eventFeed';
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
  }, [load]);

  const retry = useCallback(() => {
    setLoading(true);
    load(true);
  }, [load]);

  return { events, loading, failed, retry };
}
