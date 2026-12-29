import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import Button from '../components/ui/Button';
import Mark from '../components/ui/Mark';
import { Color, Space, Type } from '../constants/design';

export default function NotFoundScreen() {
  return (
    <View role="main" style={styles.screen}>
      <Mark size={64} core="transparent" breathing />
      <Text accessibilityRole="header" style={[Type.title, styles.center, { color: Color.text }]}>
        Nothing at this address
      </Text>
      <Text style={[Type.body, styles.center, { color: Color.text2, maxWidth: 340 }]}>
        The link may be old, or the activity may have been taken down.
      </Text>
      <Button
        title="See what’s on"
        onPress={() => router.replace('/home')}
        style={{ marginTop: 12 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: Space.xl,
    backgroundColor: Color.ground,
  },
  center: { textAlign: 'center' },
});
