import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Type } from '../constants/design';
import type { usePerson } from '../lib/usePerson';
import Avatar from './Avatar';
import QualityBadge from './QualityBadge';
import Ring from './ui/Ring';
import { Section } from './ui/Screen';

type Person = ReturnType<typeof usePerson>;

/** The top of someone's page: their face inside their level, and the numbers. */
export function PersonHeader({
  person,
  uid,
  name,
  photoURL,
  yours,
  accessory,
}: {
  person: Person;
  uid: string;
  name: string;
  photoURL?: string | null;
  yours?: boolean;
  /** Sits on the corner of the photo. */
  accessory?: React.ReactNode;
}) {
  const { level } = person;
  return (
    <View style={{ gap: 20 }}>
      <View style={styles.head}>
        <View accessibilityLabel={`Level: ${level.name}`}>
          <Ring progress={level.progress} size={112} thickness={5.5}>
            <Avatar uid={uid} name={name} photoURL={photoURL} size={88} />
          </Ring>
          {!!accessory && <View style={styles.accessory}>{accessory}</View>}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text accessibilityRole="header" style={[Type.title, { color: Color.text }]} numberOfLines={2}>
            {name}
          </Text>
          <Text style={[Type.bodyStrong, { color: Color.indigoInk }]}>{level.name}</Text>
          {yours && !!level.next && (
            <Text style={[Type.small, { color: Color.text2 }]}>
              {level.remaining === 1 ? `One more makes you a ${level.next}` : `${level.remaining} more to ${level.next}`}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.numbers}>
        <Number value={person.attended.length} label="Been to" />
        <Number value={person.hosted.length} label="Hosted" />
        <Number value={person.stamps.filter((stamp) => stamp.earned).length} label="Stamps" />
        <Number
          value={person.reputation?.averageStars ? person.reputation.averageStars.toFixed(1) : 'New'}
          label="Rating"
        />
      </View>
    </View>
  );
}

function Number({ value, label }: { value: number | string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.number}>
      <Text style={[Type.number, { color: Color.text }]}>{value}</Text>
      <Text style={[Type.caption, { color: Color.text2 }]}>{label}</Text>
    </View>
  );
}

/** What people have said, most often first. */
export function Praise({ person, title }: { person: Person; title: string }) {
  const counts = Object.entries(person.reputation?.qualityCounts ?? {}).sort(([, a], [, b]) => b - a);
  if (!counts.length) return null;
  return (
    <Section title={title}>
      <View style={styles.praise}>
        {counts.slice(0, 8).map(([key, count]) => (
          <QualityBadge key={key} qualityKey={key} count={count} />
        ))}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  accessory: { position: 'absolute', right: 0, bottom: 0 },
  numbers: {
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Color.line,
    backgroundColor: Color.raised,
  },
  number: { flex: 1, alignItems: 'center', gap: 1 },
  praise: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
