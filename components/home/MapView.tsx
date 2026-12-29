import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Color, Layout, Radius, Shadow, Space, Type } from '../../constants/design';
import { DEFAULT_MAP_CENTER } from '../../lib/config';
import { distanceToEvent, hasCoords, type Coords } from '../../lib/geo';
import { categoryByLabel } from '../../lib/taxonomy';
import { useEventFeed } from '../../lib/useEventFeed';
import { useNearby } from '../../lib/useNearby';
import EventCard from '../EventCard';
import TileMap, { type MapMarker } from '../TileMap';
import { IconButton } from '../ui/Button';
import Enter from '../ui/Enter';
import { Loading } from '../ui/Screen';
import ViewSwitcher, { type ViewMode } from './ViewSwitcher';

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** What is on, by where it is. */
export default function MapView({
  viewMode,
  setViewMode,
}: {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
}) {
  const insets = useSafeAreaInsets();
  const { events, loading } = useEventFeed();
  const nearby = useNearby();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const placed = useMemo(() => events.filter(hasCoords), [events]);
  const markers = useMemo<MapMarker[]>(
    () =>
      placed.map((event) => {
        const category = categoryByLabel(event.type);
        return {
          id: String(event.id),
          latitude: event.latitude!,
          longitude: event.longitude!,
          label: event.title,
          icon: category?.icon ?? 'pin',
          hue: category?.hue ?? 'indigo',
          selected: String(event.id) === selectedId,
        };
      }),
    [placed, selectedId]
  );

  // Where the person is, or else the middle of what is on. The median, since
  // one activity in another city would drag an average out to sea.
  const focus = useMemo<Coords>(() => {
    if (nearby.coords) return nearby.coords;
    if (!placed.length) return DEFAULT_MAP_CENTER;
    return {
      latitude: median(placed.map((event) => event.latitude!)),
      longitude: median(placed.map((event) => event.longitude!)),
    };
  }, [placed, nearby.coords]);

  const selected = placed.find((event) => String(event.id) === selectedId);
  const unplaced = events.length - placed.length;

  if (loading) {
    return (
      <View style={styles.wait}>
        <Loading />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <TileMap
        markers={markers}
        focus={focus}
        me={nearby.coords}
        onMarkerPress={(marker) => setSelectedId(marker?.id ?? null)}
        onLocate={nearby.request}
      />

      <View style={[styles.top, { top: insets.top + 14 }]}>
        <ViewSwitcher mode={viewMode} onChange={setViewMode} />
      </View>

      {['denied', 'unavailable'].includes(nearby.status) && !selected && (
        <Note text="Your location is switched off. You can allow it in your browser’s settings." />
      )}
      {!placed.length && <Note text="Nothing to show on the map yet." />}
      {placed.length > 0 && unplaced > 0 && !selected && nearby.status !== 'denied' && (
        <Note text={unplaced === 1 ? '1 more activity has no address on the map.' : `${unplaced} more have no address on the map.`} />
      )}

      {!!selected && (
        <Enter key={selected.id} style={styles.sheet}>
          <EventCard event={selected} distance={distanceToEvent(nearby.coords, selected)} />
          <View style={styles.dismiss}>
            <IconButton name="close" label="Close" size={36} onPress={() => setSelectedId(null)} />
          </View>
        </Enter>
      )}
    </View>
  );
}

function Note({ text }: { text: string }) {
  return (
    <View style={styles.note}>
      <Text style={[Type.small, { color: Color.text, textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wait: { flex: 1, justifyContent: 'center', backgroundColor: Color.ground },
  top: { position: 'absolute', alignSelf: 'center' },
  sheet: {
    position: 'absolute',
    left: Space.gutter,
    right: Space.gutter,
    bottom: 108,
    maxWidth: Layout.page - 180,
    marginHorizontal: 'auto',
  },
  dismiss: { position: 'absolute', top: -14, right: -6 },
  note: {
    position: 'absolute',
    bottom: 112,
    alignSelf: 'center',
    maxWidth: 300,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.control,
    backgroundColor: Color.raised,
    borderWidth: 1,
    borderColor: Color.line,
    ...Shadow.float,
  },
});
