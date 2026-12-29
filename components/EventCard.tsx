import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Night, Radius, Shadow, Type } from '../constants/design';
import { formatEventDateLabel, formatEventTime } from '../lib/eventTime';
import { formatDistance } from '../lib/geo';
import { formatPrice } from '../lib/money';
import { joinLabel, usePlaces } from '../lib/places';
import { categoryByLabel } from '../lib/taxonomy';
import type { Event } from '../lib/types';
import EventMediaBackground from './EventMediaBackground';
import Icon, { type IconName } from './Icon';
import Button, { IconButton } from './ui/Button';
import { eased, web, type PressState } from './ui/web';

/**
 * An activity as a card: its picture, blurred and cropped, behind what someone
 * needs to choose. No sound here; the picture is only a mood.
 */
export default function EventCard({
  event,
  distance,
  note,
}: {
  event: Event;
  /** Kilometres away, when that is known. */
  distance?: number | null;
  /** A line in place of the price, such as when someone went. */
  note?: string;
}) {
  const { standing, join, isSaved, toggleSaved, busyId } = usePlaces();
  const state = standing(event);
  const category = categoryByLabel(event.type);
  const capacity = Number(event.maxAttendees || 0);
  const left = capacity > 0 ? capacity - Number(event.attendees || 0) : null;
  const saved = isSaved(event.id);
  const joinable = !['over', 'off'].includes(state);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/activity_detail', params: { eventId: String(event.id) } })}
      accessibilityRole="link"
      accessibilityLabel={`${event.title}, ${formatEventDateLabel(event)}`}
      style={(state) => [
        styles.card,
        eased,
        (state as PressState).hovered && web({ transform: 'translateY(-3px)' }),
        state.pressed && { transform: [{ scale: 0.985 }] },
      ]}
    >
      <EventMediaBackground event={event} active={false} shape="wide" blurRadius={7} style={styles.picture} />
      <View style={styles.shade} />

      <View style={styles.inside}>
        <View style={styles.top}>
          {!!category && (
            <View style={styles.kicker}>
              <Icon name={category.icon} size={15} color={Night[category.hue]} />
              <Text style={[Type.label, { color: Night.text }]}>{category.label}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <IconButton
            name="heart"
            label={saved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
            tone="glass"
            size={40}
            filled={saved}
            color={saved ? Night.coral : Night.text}
            onPress={() => toggleSaved(event)}
          />
        </View>

        <View style={{ flex: 1 }} />
        <Text style={[Type.heading, styles.title]} numberOfLines={2}>
          {event.title}
        </Text>
        <Line icon="clock" text={`${formatEventDateLabel(event)}, ${formatEventTime(event)}`} />
        <Line
          icon="pin"
          text={[event.location, distance == null ? null : `${formatDistance(distance)} away`].filter(Boolean).join(', ')}
        />
        <View style={styles.foot}>
          <Text style={[Type.smallStrong, { color: Night.text }]}>
            {note ?? formatPrice(event.cost)}
            {!note && left !== null && left > 0 && left <= 5 && (
              <Text style={{ color: Night.coral }}>{left === 1 ? '   Last place' : `   ${left} places left`}</Text>
            )}
          </Text>
          <View style={{ flex: 1 }} />
          {joinable && (
            <Button
              title={joinLabel(event, state)}
              size="sm"
              icon={state === 'in' ? 'check' : undefined}
              variant={state === 'in' ? 'joined' : ['asked', 'waiting', 'hosting'].includes(state) ? 'glass' : 'light'}
              busy={busyId === String(event.id)}
              onPress={() => join(event)}
            />
          )}
        </View>
      </View>
    </Pressable>
  );
}

function Line({ icon, text }: { icon: IconName; text: string }) {
  if (!text) return null;
  return (
    <View style={styles.line}>
      <Icon name={icon} size={14} color={Night.text2} />
      <Text style={[Type.small, { color: Night.text2, flex: 1 }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 232,
    borderRadius: Radius.card,
    overflow: 'hidden',
    backgroundColor: Night.ground,
    ...Shadow.card,
  },
  // Oversized: a blur reaches past its edges, and would leave a pale fringe.
  picture: { top: '-6%', left: '-6%', width: '112%', height: '112%' },
  shade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(11,15,26,0.34)',
    ...web({ backgroundImage: 'linear-gradient(180deg, rgba(11,15,26,.16), rgba(11,15,26,.72))' }),
  },
  inside: { flex: 1, padding: 15, gap: 5 },
  top: { flexDirection: 'row', alignItems: 'center' },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { color: Night.text, marginBottom: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7, minHeight: 36 },
});
