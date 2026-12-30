import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';

import { dataService } from '../Backend/firebase';
import Celebration, { type Moment } from '../components/Celebration';
import { showAlert } from './alert';
import { useAuth } from './auth';
import { invalidateEventFeedCache } from './eventFeed';
import { hasEventEnded } from './eventTime';
import { formatPrice } from './money';
import { recordSignal } from './signals';
import type { AttendeeReason, AttendeeStatus, Event } from './types';

/**
 * Where the signed-in person stands with every activity: saved, in, waiting,
 * hosting. One copy for the whole app, so the feed, the cards and the activity
 * itself can never disagree, and one way of joining, so none of them can skip
 * a step.
 */
export type Place = { status: AttendeeStatus; reason: AttendeeReason };

/** What the main button on an activity says and does. */
export type Standing =
  | 'open'
  | 'ask'
  | 'full'
  | 'in'
  | 'asked'
  | 'pay'
  | 'waiting'
  | 'hosting'
  | 'over'
  | 'off';

type Places = {
  isSaved: (eventId: string | number) => boolean;
  placeAt: (eventId: string | number) => Place | null;
  standing: (event: Event) => Standing;
  toggleSaved: (event: Event) => void;
  /** Joins, asks, queues or goes to pay, whichever this activity calls for. */
  join: (event: Event) => Promise<void>;
  /** Asks first, then gives up the place. Resolves true if it was given up. */
  leave: (event: Event) => Promise<boolean>;
  /** The activity being joined right now. */
  busyId: string | null;
  refresh: () => Promise<void>;
};

const PlacesContext = createContext<Places | null>(null);

export const usePlaces = (): Places => {
  const value = useContext(PlacesContext);
  if (!value) throw new Error('usePlaces needs a PlacesProvider above it');
  return value;
};

export const joinLabel = (event: Event, standing: Standing): string => {
  const paid = Number(event.cost || 0) > 0;
  switch (standing) {
    case 'open':
      return paid ? `Join for ${formatPrice(event.cost)}` : 'Join';
    case 'ask':
      return 'Ask to join';
    case 'full':
      return 'Join the waitlist';
    case 'in':
      return 'You’re in';
    case 'asked':
      return 'Asked';
    case 'pay':
      return `Pay ${formatPrice(event.cost)}`;
    case 'waiting':
      return 'On the waitlist';
    case 'hosting':
      return 'Manage';
    case 'over':
      return 'It’s over';
    case 'off':
      return 'Cancelled';
  }
};

export function PlacesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [places, setPlaces] = useState<ReadonlyMap<string, Place>>(new Map());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [moment, setMoment] = useState<Moment | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setSaved(new Set());
      setPlaces(new Map());
      return;
    }
    const [favorites, commitments] = await Promise.all([
      dataService.getUserFavorites().catch(() => null),
      dataService.getUserCommitments().catch(() => null),
    ]);
    // A failed read leaves what was known alone, rather than emptying it.
    if (favorites) setSaved(new Set(favorites.map(String)));
    if (commitments) {
      setPlaces(
        new Map(
          commitments.map((item) => [
            String(item.eventId),
            { status: item.status, reason: (item.reason ?? 'direct') as AttendeeReason },
          ])
        )
      );
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const placeAt = useCallback(
    (eventId: string | number) => {
      const place = places.get(String(eventId));
      return place && place.status !== 'declined' ? place : null;
    },
    [places]
  );

  const standing = useCallback(
    (event: Event): Standing => {
      if (event.status && event.status !== 'active') return 'off';
      if (user && event.createdBy === user.uid) return 'hosting';
      if (hasEventEnded(event)) return 'over';

      const place = placeAt(event.id);
      if (place?.status === 'confirmed') return 'in';
      if (place?.status === 'waitlisted') return 'waiting';
      // Asked to pay, and it has been made free since: joining settles it.
      const freeNow = place?.reason === 'payment' && !(Number(event.cost) > 0);
      if (place && !freeNow) return place.reason === 'payment' ? 'pay' : 'asked';

      const capacity = Number(event.maxAttendees || 0);
      if (capacity > 0 && Number(event.attendees || 0) >= capacity) return 'full';
      return event.requiresApproval && !freeNow ? 'ask' : 'open';
    },
    [user, placeAt]
  );

  const needAccount = useCallback(() => {
    showAlert('Sign in to join in', 'It takes a minute, and you’ll come straight back.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Sign in', onPress: () => router.push('/login') },
    ]);
  }, []);

  const toggleSaved = useCallback(
    (event: Event) => {
      if (!user) return needAccount();
      const id = String(event.id);
      const wasSaved = saved.has(id);
      const set = (on: boolean) =>
        setSaved((current) => {
          const next = new Set(current);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        });

      // Shown at once, and put back if it did not take.
      set(!wasSaved);
      recordSignal(event, wasSaved ? 'unfavorite' : 'favorite');
      (wasSaved ? dataService.removeFromFavorites(id) : dataService.addToFavorites(id)).catch(() => {
        set(wasSaved);
        showAlert('That didn’t save', 'Check your connection and try again.');
      });
    },
    [user, saved, needAccount]
  );

  const join = useCallback(
    async (event: Event) => {
      const id = String(event.id);
      const now = standing(event);
      const open = () => router.push({ pathname: '/activity_detail', params: { eventId: id } });

      if (now === 'hosting') return router.push({ pathname: '/manage_event', params: { eventId: id } });
      if (now === 'pay') return router.push({ pathname: '/payment', params: { eventId: id } });
      if (!['open', 'ask', 'full'].includes(now)) return open();
      if (!user) return needAccount();
      if (busyId) return;

      setBusyId(id);
      try {
        const outcome = await dataService.joinEvent(id);
        setPlaces((current) =>
          new Map(current).set(id, { status: outcome.status, reason: outcome.reason as AttendeeReason })
        );
        recordSignal(event, 'join');
        invalidateEventFeedCache();
        if (outcome.reason === 'payment') {
          router.push({ pathname: '/payment', params: { eventId: id } });
        } else {
          setMoment({ event, status: outcome.status });
        }
      } catch (error: any) {
        showAlert('You’re not in yet', error?.message || 'Something went wrong. Try again.');
      } finally {
        setBusyId(null);
      }
    },
    [standing, user, busyId, needAccount]
  );

  const leave = useCallback(
    (event: Event) =>
      new Promise<boolean>((resolve) => {
        const id = String(event.id);
        const place = placeAt(id);
        const confirmed = place?.status === 'confirmed';
        const paid = confirmed && Number(event.cost || 0) > 0;
        showAlert(
          confirmed ? 'Give up your place?' : 'Withdraw?',
          paid
            ? 'Someone else can have it then, but leaving doesn’t get your money back. Write to the host first: if they take you off the list, you’re refunded in full.'
            : confirmed
              ? 'Someone else can have it then.'
              : `You won’t be considered for ${event.title} any more.`,
          [
            { text: confirmed ? 'Keep it' : 'Stay', style: 'cancel', onPress: () => resolve(false) },
            {
              text: confirmed ? 'Give it up' : 'Withdraw',
              style: 'destructive',
              onPress: async () => {
                try {
                  await dataService.leaveEvent(id);
                  setPlaces((current) => {
                    const next = new Map(current);
                    next.delete(id);
                    return next;
                  });
                  recordSignal(event, 'leave');
                  invalidateEventFeedCache();
                  resolve(true);
                } catch (error: any) {
                  showAlert('That didn’t work', error?.message || 'Try again.');
                  resolve(false);
                }
              },
            },
          ]
        );
      }),
    [placeAt]
  );

  const value = useMemo<Places>(
    () => ({
      isSaved: (id) => saved.has(String(id)),
      placeAt,
      standing,
      toggleSaved,
      join,
      leave,
      busyId,
      refresh,
    }),
    [saved, placeAt, standing, toggleSaved, join, leave, busyId, refresh]
  );

  return (
    <PlacesContext.Provider value={value}>
      {children}
      {!!moment && <Celebration moment={moment} onDone={() => setMoment(null)} />}
    </PlacesContext.Provider>
  );
}
