import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, type ErrorBoundaryProps } from 'expo-router';

import { Color, Space, Type } from '../constants/design';
import Button from './ui/Button';
import Mark from './ui/Mark';

/**
 * What someone sees when a screen fails.
 *
 * An uncaught error used to leave a blank page with no way out. This says so
 * plainly and offers two ways on.
 */
export default function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error('Screen crashed:', error);
  }, [error]);

  return (
    <View role="main" style={styles.screen}>
      <Mark size={64} core={Color.coral} />
      <Text accessibilityRole="header" style={[Type.title, styles.center, { color: Color.text }]}>
        That didn’t work
      </Text>
      <Text style={[Type.body, styles.center, { color: Color.text2, maxWidth: 340 }]}>
        This screen ran into a problem. Nothing you had saved is lost.
      </Text>
      <View style={styles.actions}>
        <Button title="Try again" icon="undo" onPress={() => retry()} />
        <Button title="Back to activities" variant="quiet" onPress={() => router.replace('/home')} />
      </View>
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
  actions: { marginTop: 12, gap: 6, alignItems: 'center' },
});
