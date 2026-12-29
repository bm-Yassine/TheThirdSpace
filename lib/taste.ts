import { useEffect, useMemo, useState } from 'react';

import { dataService } from '../Backend/firebase';
import { useAuth } from './auth';
import type { Event } from './types';

/**
 * What someone's own past says about them: the kinds of thing they go to, what
 * they usually spend, and who they have met there.
 *
 * Worked out on the device, for the person's own feed. None of it is stored.
 */
export type Taste = {
  pastTypes: ReadonlySet<string>;
  affinityTags: string[];
  typicalSpend?: number;
  /** People who were at something they were also at. */
  met: ReadonlySet<string>;
};

const EMPTY: Taste = { pastTypes: new Set(), affinityTags: [], met: new Set() };

/** Far enough back to know someone; near enough to still be true. */
const RECENT = 15;

let cached: { uid: string; at: number; value: Promise<Taste> } | null = null;
const FRESH_FOR = 10 * 60_000;

const load = async (uid: string): Promise<Taste> => {
  const events = ((await dataService.getAttendedEvents(uid)) as Event[])
    .sort((a, b) => String(b.startsAt).localeCompare(String(a.startsAt)))
    .slice(0, RECENT);
  if (!events.length) return EMPTY;

  const crowds = await Promise.all(
    events.map((event) => dataService.getEventParticipants(String(event.id), 'confirmed').catch(() => []))
  );
  const met = new Set<string>();
  crowds.flat().forEach((person) => person.uid && met.add(person.uid));
  events.forEach((event) => event.createdBy && met.add(event.createdBy));
  met.delete(uid);

  const paid = events.map((event) => Number(event.cost || 0)).filter((cost) => cost > 0);
  return {
    pastTypes: new Set(events.map((event) => (event.type || '').trim().toLowerCase()).filter(Boolean)),
    affinityTags: [...new Set(events.flatMap((event) => event.tags || []))],
    typicalSpend: paid.length ? paid.reduce((sum, cost) => sum + cost, 0) / paid.length : undefined,
    met,
  };
};

export const forgetTaste = () => {
  cached = null;
};

export function useTaste(): Taste {
  const { user } = useAuth();
  const [taste, setTaste] = useState<Taste>(EMPTY);

  useEffect(() => {
    if (!user) {
      setTaste(EMPTY);
      return;
    }
    if (!cached || cached.uid !== user.uid || Date.now() - cached.at > FRESH_FOR) {
      cached = { uid: user.uid, at: Date.now(), value: load(user.uid) };
    }
    let active = true;
    cached.value.then((value) => active && setTaste(value)).catch(() => forgetTaste());
    return () => {
      active = false;
    };
  }, [user]);

  return taste;
}

/**
 * How many people going to each activity this person has already met.
 * Only looked up for someone who has been to something, and only for the
 * activities given, which is the handful at the top of a feed.
 */
export function useFamiliarFaces(events: Event[], met: ReadonlySet<string>): (event: Event) => number {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const ids = useMemo(() => events.map((event) => String(event.id)).join(' '), [events]);

  useEffect(() => {
    if (!met.size || !ids) return;
    let active = true;
    Promise.all(
      ids.split(' ').map(async (id) => {
        const going = await dataService.getEventParticipants(id, 'confirmed').catch(() => []);
        return [id, going.filter((person) => met.has(person.uid)).length] as const;
      })
    ).then((entries) => active && setCounts(Object.fromEntries(entries)));
    return () => {
      active = false;
    };
  }, [ids, met]);

  return useMemo(() => (event: Event) => counts[String(event.id)] ?? 0, [counts]);
}
