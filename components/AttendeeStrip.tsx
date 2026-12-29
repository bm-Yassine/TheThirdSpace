import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { dataService } from '../Backend/firebase';
import { Color, Type } from '../constants/design';
import { useAuth } from '../lib/auth';
import { useTaste } from '../lib/taste';
import type { Attendee } from '../lib/types';
import Avatar from './Avatar';

/**
 * Who else is going, with anyone you have met before at the front.
 *
 * Only confirmed people are shown: who has asked and who is waiting is between
 * them and the host. Every face opens that person's page.
 */
const MOST = 14;

export default function AttendeeStrip({ eventId, version }: { eventId: string; version?: string }) {
  const { user } = useAuth();
  const { met } = useTaste();
  const [people, setPeople] = useState<Attendee[]>([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    dataService
      .getEventParticipants(eventId, 'confirmed')
      .then((list) => active && setPeople(list))
      // A failed read hides the strip rather than breaking the page.
      .catch(() => active && setPeople([]));
    return () => {
      active = false;
    };
    // `version` changes when the viewer joins or leaves.
  }, [eventId, user, version]);

  if (!people.length) return null;

  const known = people.filter((person) => met.has(person.uid) && person.uid !== user?.uid);
  const ordered = [...known, ...people.filter((person) => !known.includes(person))];

  return (
    <View style={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {ordered.slice(0, MOST).map((person) => {
          const isKnown = known.includes(person);
          const name = person.uid === user?.uid ? 'You' : person.name.split(' ')[0];
          return (
            <Pressable
              key={person.uid}
              onPress={() =>
                router.push({ pathname: '/organizer_info', params: { uid: person.uid, name: person.name } })
              }
              accessibilityRole="link"
              accessibilityLabel={`${person.name}${isKnown ? ', you’ve met' : ''}`}
              style={({ pressed }) => [styles.person, pressed && { opacity: 0.7 }]}
            >
              <View style={[styles.face, isKnown && { borderColor: Color.coral }]}>
                <Avatar uid={person.uid} name={person.name} photoURL={person.photoURL} size={46} />
              </View>
              <Text style={[Type.caption, { color: isKnown ? Color.coralInk : Color.text2 }]} numberOfLines={1}>
                {name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {known.length > 0 && (
        <Text style={[Type.small, { color: Color.coralInk }]}>
          {known.length === 1
            ? `You’ve been to something with ${known[0].name.split(' ')[0]} before.`
            : `You’ve been to something with ${known.length} of them before.`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 12 },
  person: { width: 58, alignItems: 'center', gap: 5 },
  face: { padding: 3, borderRadius: 30, borderWidth: 2.5, borderColor: 'transparent' },
});
