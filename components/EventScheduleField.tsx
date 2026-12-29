import React, { useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Type } from '../constants/design';
import { Choice } from './ui/Chip';
import { arrowKeys, eased, stateOf } from './ui/web';

/**
 * Choosing a day, a time and how long.
 *
 * Built from plain views because the usual native picker has no web version.
 * A row of days suits the job anyway: almost everything is in the next few
 * weeks.
 */
const DAYS_AHEAD = 90;
const STEP = 15;

export type EventSchedule = {
  /** Local calendar day, `YYYY-MM-DD`. */
  date: string;
  /** 24h local time, `HH:mm`. */
  time: string;
  durationMinutes: number;
};

const LENGTHS = [
  { label: '30 min', minutes: 30 },
  { label: '1 h', minutes: 60 },
  { label: '1 h 30', minutes: 90 },
  { label: '2 h', minutes: 120 },
  { label: '3 h', minutes: 180 },
  { label: '4 h', minutes: 240 },
  { label: 'All day', minutes: 480 },
];

const two = (value: number) => String(value).padStart(2, '0');

export const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

export const toTimeKey = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;

/** Tomorrow evening: when most things people put up here will be. */
export const defaultSchedule = (): EventSchedule => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(19, 0, 0, 0);
  return { date: toDateKey(date), time: toTimeKey(date), durationMinutes: 120 };
};

const at = (time: string, plusMinutes = 0) => {
  const [hour, minute] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(hour, minute + plusMinutes, 0, 0);
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

export default function EventScheduleField({
  value,
  onChange,
}: {
  value: EventSchedule;
  onChange: (next: EventSchedule) => void;
}) {
  const days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
      const date = new Date(today);
      date.setDate(today.getDate() + offset);
      return {
        key: toDateKey(date),
        name:
          offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : date.toLocaleDateString(undefined, { weekday: 'short' }),
        number: date.getDate(),
        month: date.toLocaleDateString(undefined, { month: 'short' }),
      };
    });
  }, []);

  // From six in the morning round to a quarter to six: nobody scrolls past the
  // small hours to get to lunch.
  const times = useMemo(
    () =>
      Array.from({ length: (24 * 60) / STEP }, (_, slot) => {
        const minutes = (slot * STEP + 6 * 60) % (24 * 60);
        return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
      }),
    []
  );

  const dayRow = useRef<ScrollView>(null);
  const timeRow = useRef<ScrollView>(null);
  const brought = useRef({ day: '', time: '' });
  // Widths depend on the language, so where to scroll to comes from layout.
  const bring = (kind: 'day' | 'time', key: string, x: number) => {
    if (brought.current[kind] === key) return;
    brought.current[kind] = key;
    (kind === 'day' ? dayRow : timeRow).current?.scrollTo({ x: Math.max(0, x - 60), animated: false });
  };

  return (
    <View style={{ gap: 14 }}>
      <ScrollView ref={dayRow} {...arrowKeys} accessibilityRole="radiogroup" accessibilityLabel="Day" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {days.map((day) => {
          const on = day.key === value.date;
          const ink = on ? Color.onIndigo : Color.text;
          return (
            <Pressable
              key={day.key}
              onPress={() => onChange({ ...value, date: day.key })}
              onLayout={({ nativeEvent }) => on && bring('day', day.key, nativeEvent.layout.x)}
              accessibilityRole="radio"
              {...stateOf({ checked: on })}
              tabIndex={on ? 0 : -1}
              accessibilityLabel={`${day.name} ${day.number} ${day.month}`}
              style={({ pressed }) => [styles.day, eased, on && styles.on, pressed && { transform: [{ scale: 0.95 }] }]}
            >
              <Text style={[Type.caption, { color: on ? ink : Color.text2 }]}>{day.name}</Text>
              <Text style={[Type.number, { color: ink }]}>{day.number}</Text>
              <Text style={[Type.caption, { color: on ? ink : Color.text2 }]}>{day.month}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView ref={timeRow} {...arrowKeys} accessibilityRole="radiogroup" accessibilityLabel="Start time" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {times.map((slot) => {
          const on = slot === value.time;
          return (
            <Pressable
              key={slot}
              onPress={() => onChange({ ...value, time: slot })}
              onLayout={({ nativeEvent }) => on && bring('time', slot, nativeEvent.layout.x)}
              accessibilityRole="radio"
              {...stateOf({ checked: on })}
              tabIndex={on ? 0 : -1}
              accessibilityLabel={`Starts at ${at(slot)}`}
              style={({ pressed }) => [styles.time, eased, on && styles.on, pressed && { transform: [{ scale: 0.95 }] }]}
            >
              <Text style={[Type.smallStrong, { color: on ? Color.onIndigo : Color.text }]}>{at(slot)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.wrap}>
        {LENGTHS.map((length) => (
          <Choice
            key={length.minutes}
            label={length.label}
            selected={value.durationMinutes === length.minutes}
            onPress={() => onChange({ ...value, durationMinutes: length.minutes })}
          />
        ))}
      </View>
      <Text style={[Type.small, { color: Color.text2 }]}>
        {at(value.time)} to {at(value.time, value.durationMinutes)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: {
    minWidth: 68,
    alignItems: 'center',
    gap: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: Radius.control,
    borderWidth: 1,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
  },
  time: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
  },
  on: { backgroundColor: Color.indigo, borderColor: Color.indigo },
});
