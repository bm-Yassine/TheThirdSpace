import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Color, NAV_CLEARANCE, Space, Type } from '../../constants/design';
import { applyFilters, emptyFilters, isFilterActive, type EventFilters } from '../../lib/eventFilters';
import { sortEvents, type SortKey } from '../../lib/eventSort';
import { distanceToEvent } from '../../lib/geo';
import { useEventFeed } from '../../lib/useEventFeed';
import { useNearby } from '../../lib/useNearby';
import EmptyFeed from '../EmptyFeed';
import EventCard from '../EventCard';
import EventFilterBar from '../EventFilterBar';
import Enter from '../ui/Enter';
import { Loading } from '../ui/Screen';
import ViewSwitcher, { type ViewMode } from './ViewSwitcher';

/** Everything that is on, in whatever order the person wants it. */
export default function CardsView({
  viewMode,
  setViewMode,
}: {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { events, loading, failed, retry } = useEventFeed();
  const nearby = useNearby();
  const [filters, setFilters] = useState<EventFilters>(emptyFilters);
  const [sort, setSort] = useState<SortKey>('soonest');

  const shown = useMemo(
    () => sortEvents(applyFilters(events, filters), sort, nearby.coords),
    [events, filters, sort, nearby.coords]
  );
  const columns = width >= 1180 ? 3 : width >= 760 ? 2 : 1;

  const chooseSort = (next: SortKey) => {
    setSort(next);
    // Asked for now, when it is plain what it is for.
    if (next === 'nearest' && nearby.status !== 'granted') nearby.request();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: Color.ground }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: NAV_CLEARANCE + insets.bottom }]}
    >
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[Type.title, { color: Color.text, flex: 1 }]}>
          What’s on
        </Text>
        <ViewSwitcher mode={viewMode} onChange={setViewMode} />
      </View>

      <EventFilterBar
        events={events}
        filters={filters}
        onFilters={setFilters}
        sort={sort}
        onSort={chooseSort}
        resultCount={shown.length}
      />
      {sort === 'nearest' && ['denied', 'unavailable'].includes(nearby.status) && (
        <Text style={[Type.small, { color: Color.coralInk }]}>
          Your location is switched off, so these are in date order. You can allow it in your browser’s settings.
        </Text>
      )}

      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <EmptyFeed
          onPage
          failed={failed && events.length === 0}
          filtered={isFilterActive(filters)}
          onClearFilters={() => setFilters(emptyFilters)}
          onRetry={retry}
        />
      ) : (
        <View style={styles.grid}>
          {shown.map((event, index) => (
            <Enter
              // A new order is a new arrangement, and arrives as one.
              key={`${sort}-${event.id}`}
              index={index}
              style={{ width: columns === 1 ? '100%' : `${100 / columns - 1.4}%` }}
            >
              <EventCard event={event} distance={distanceToEvent(nearby.coords, event)} />
            </Enter>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 1160, alignSelf: 'center', paddingHorizontal: Space.gutter, gap: Space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
});
