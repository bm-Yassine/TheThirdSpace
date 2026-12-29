import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { dataService } from '../Backend/firebase';
import EventCard from '../components/EventCard';
import Button from '../components/ui/Button';
import Enter from '../components/ui/Enter';
import Screen, { Empty, Loading, Section } from '../components/ui/Screen';
import { useAuth } from '../lib/auth';
import { isHiddenHost } from '../lib/eventFeed';
import { byStartAscending, byStartDescending, hasEventEnded } from '../lib/eventTime';
import { usePlaces } from '../lib/places';
import type { Event } from '../lib/types';

/** What someone put aside to decide about. */
export default function SavedScreen() {
  const { user, initializing } = useAuth();
  const { isSaved } = usePlaces();
  const { width } = useWindowDimensions();
  const [events, setEvents] = useState<Event[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (initializing) return;
      if (!user) return router.replace('/login');
      let active = true;
      dataService
        .getUserFavorites()
        .then((ids) => Promise.all(ids.map((id) => dataService.getEvent(String(id)))))
        .then((found) => active && setEvents(
          found.filter((event: any) => event && event.status !== 'removed' && !isHiddenHost(event.createdBy)) as Event[]
        ))
        .catch(() => active && setEvents((current) => current ?? []));
      return () => {
        active = false;
      };
    }, [initializing, user])
  );

  // Taking one off the list here removes it straight away.
  const [ahead, gone] = useMemo(() => {
    const kept = (events ?? []).filter((event) => isSaved(event.id));
    return [
      kept.filter((event) => !hasEventEnded(event)).sort(byStartAscending),
      kept.filter((event) => hasEventEnded(event)).sort(byStartDescending),
    ];
  }, [events, isSaved]);

  const half = width >= 620 ? '48.8%' : '100%';
  const grid = (list: Event[]) => (
    <View style={styles.grid}>
      {list.map((event, index) => (
        <Enter key={event.id} index={index} style={{ width: half }}>
          <EventCard event={event} />
        </Enter>
      ))}
    </View>
  );

  return (
    <Screen title="Saved" nav="favorites">
      {!events ? (
        <Loading />
      ) : !ahead.length && !gone.length ? (
        <Empty
          icon="heart"
          title="Keep the maybes here"
          body="Press the heart on anything that catches your eye, and decide later."
          action={<Button title="See what’s on" onPress={() => router.replace('/home')} />}
        />
      ) : (
        <>
          {grid(ahead)}
          {gone.length > 0 && <Section title="Missed these">{grid(gone)}</Section>}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 } });
