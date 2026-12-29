import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Color, Type } from '../constants/design';
import Avatar from './Avatar';
import { Card } from './ui/Screen';

/**
 * Someone in a list. Pressing them opens their page.
 *
 * Whatever can be done about them sits beside that, never inside it: a button
 * within a button cannot be reached by keyboard or screen reader.
 */
export default function PersonRow({
  uid,
  name,
  photoURL,
  detail,
  actions,
}: {
  uid: string;
  name: string;
  photoURL?: string | null;
  detail?: string;
  actions?: React.ReactNode;
}) {
  return (
    <Card style={styles.row}>
      <Pressable
        onPress={() => router.push({ pathname: '/organizer_info', params: { uid, name } })}
        accessibilityRole="link"
        accessibilityLabel={`${name}’s page`}
        style={({ pressed }) => [styles.person, pressed && { opacity: 0.7 }]}
      >
        <Avatar uid={uid} name={name} photoURL={photoURL} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={[Type.subhead, { color: Color.text }]} numberOfLines={1}>
            {name}
          </Text>
          {!!detail && <Text style={[Type.small, { color: Color.text2 }]}>{detail}</Text>}
        </View>
      </Pressable>
      {actions}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12 },
  person: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
