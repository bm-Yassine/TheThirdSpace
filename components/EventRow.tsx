import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Color, Radius, Type, type Hue } from '../constants/design';
import { formatEventDate, formatEventTime } from '../lib/eventTime';
import type { Event } from '../lib/types';
import EventMediaBackground from './EventMediaBackground';
import { Tag } from './ui/Chip';
import { Card } from './ui/Screen';

/** An activity in a list of someone's own. */
export default function EventRow({
  event,
  status,
  hue,
  onPress,
}: {
  event: Event;
  status?: string;
  hue?: Hue;
  onPress?: () => void;
}) {
  return (
    <Card
      style={styles.row}
      label={`${event.title}, ${formatEventDate(event)}`}
      onPress={onPress ?? (() => router.push({ pathname: '/activity_detail', params: { eventId: String(event.id) } }))}
    >
      <View style={styles.picture}>
        <EventMediaBackground event={event} active={false} shape="small" style={StyleSheet.absoluteFill} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[Type.subhead, { color: Color.text }]} numberOfLines={2}>
          {event.title}
        </Text>
        <Text style={[Type.small, { color: Color.text2 }]} numberOfLines={1}>
          {formatEventDate(event)}, {formatEventTime(event)}
        </Text>
        {!!status && (
          <View style={{ marginTop: 4 }}>
            <Tag label={status} hue={hue} small />
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 10 },
  picture: { width: 74, height: 74, borderRadius: Radius.tile, overflow: 'hidden', backgroundColor: Color.raised2 },
});
