import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Color, Night, Space, Type } from '../constants/design';
import { useAuth } from '../lib/auth';
import Button from './ui/Button';
import Enter from './ui/Enter';
import Mark from './ui/Mark';

/**
 * What someone sees when there is nothing on.
 *
 * This is the first screen of a new city as well as of a bad connection, so it
 * says which of those it is, what the place is for, and what to do next.
 */
export default function EmptyFeed({
  onPage = false,
  filtered = false,
  failed = false,
  onClearFilters,
  onRetry,
}: {
  /** On a page that follows the device's mode, rather than in the feed. */
  onPage?: boolean;
  /** Empty because of what was searched for, not for want of activities. */
  filtered?: boolean;
  failed?: boolean;
  onClearFilters?: () => void;
  onRetry?: () => void;
}) {
  const { user } = useAuth();
  const [ink, soft] = onPage ? [Color.text, Color.text2] : [Night.text, Night.text2];

  const say = failed
    ? { title: 'Can’t reach the city', body: 'Check your connection. Everything will be here when you’re back.' }
    : filtered
      ? { title: 'Nothing like that yet', body: 'Try a wider date, or one filter fewer.' }
      : user
        ? { title: 'It starts with someone', body: 'Nothing’s on nearby yet. Put something up and it’s the first thing people see.' }
        : { title: 'Find your people', body: 'See what’s happening around you, and who’s going.' };

  const action = failed ? (
    <Button title="Try again" icon="undo" onPress={onRetry} variant={onPage ? 'primary' : 'light'} />
  ) : filtered ? (
    <Button title="Clear filters" onPress={onClearFilters} variant={onPage ? 'primary' : 'light'} />
  ) : (
    <Button
      title={user ? 'Create an activity' : 'Create an account'}
      onPress={() => router.push(user ? '/create' : '/login')}
      variant={onPage ? 'primary' : 'light'}
    />
  );

  return (
    <View style={[styles.wrap, !onPage && { backgroundColor: Night.ground }]}>
      <Enter style={styles.inside}>
        <Mark size={104} ring={ink} core={onPage ? Color.indigo : Night.indigo} breathing />
        <Text accessibilityRole="header" style={[Type.hero, styles.center, { color: ink }]}>
          {say.title}
        </Text>
        <Text style={[Type.body, styles.center, { color: soft }]}>{say.body}</Text>
        <View style={{ marginTop: 14 }}>{action}</View>
      </Enter>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.xl, minHeight: 420 },
  inside: { alignItems: 'center', gap: 12, maxWidth: 360 },
  center: { textAlign: 'center' },
});
