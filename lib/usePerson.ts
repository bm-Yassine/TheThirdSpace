import { useCallback, useEffect, useMemo, useState } from 'react';

import { dataService, type UserProfile } from '../Backend/firebase';
import { byStartAscending, byStartDescending, hasEventEnded } from './eventTime';
import { levelOf, stampsFor, type History } from './stamps';
import type { Event, ReputationSummary } from './types';

/**
 * Someone's page: who they are, what they have been to and put on, and what
 * people say about them. The same for yourself as for anybody else.
 */
export function usePerson(uid: string) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [attended, setAttended] = useState<Event[]>([]);
  const [created, setCreated] = useState<Event[]>([]);
  const [reputation, setReputation] = useState<ReputationSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!uid) return setLoading(false);
    // Each on its own: one that fails leaves a gap, not a blank page.
    const [person, been, hosts, said] = await Promise.all([
      dataService.getUserProfile(uid).catch(() => null),
      dataService.getAttendedEvents(uid).catch(() => []),
      dataService.getEvents({ organizerId: uid }).catch(() => []),
      dataService.getReputation(uid).catch(() => null),
    ]);
    setProfile(person);
    setAttended((been as Event[]).sort(byStartDescending));
    setCreated((hosts as Event[]).filter((event) => event.status !== 'removed'));
    setReputation(said);
    setLoading(false);
  }, [uid]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  return useMemo(() => {
    const active = created.filter((event) => event.status !== 'cancelled');
    const hosted = active.filter((event) => hasEventEnded(event)).sort(byStartDescending);
    const hosting = active.filter((event) => !hasEventEnded(event)).sort(byStartAscending);
    const history: History = { attended, hosted, ratingCount: reputation?.ratingCount ?? 0 };
    return {
      loading,
      reload: load,
      profile,
      attended,
      hosted,
      hosting,
      cancelled: created.filter((event) => event.status === 'cancelled').sort(byStartDescending),
      reputation,
      level: levelOf(history),
      stamps: stampsFor(history),
    };
  }, [loading, load, profile, attended, created, reputation]);
}
