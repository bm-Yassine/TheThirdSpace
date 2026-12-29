import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Shadow, Space, Type } from '../constants/design';
import {
  dismissButtonFor,
  resolveAlert,
  subscribeToAlerts,
  type AlertRequest,
} from '../lib/alert';
import Button from './ui/Button';

/**
 * Renders the alert queue from `lib/alert`.
 *
 * One dialog for both platforms rather than the system's own: React Native
 * Web's `Alert` does nothing at all (see lib/alert). Mounted once, at the root.
 */
export default function AlertHost() {
  const [queue, setQueue] = useState<AlertRequest[]>([]);
  useEffect(() => subscribeToAlerts(setQueue), []);

  const request = queue[0];
  if (!request) return null;

  const dismiss = dismissButtonFor(request);
  const leave = () => dismiss && resolveAlert(request.id, dismiss);
  // Two buttons sit side by side the way a question reads; any other number
  // stacks, so each stays a full-width target.
  const pair = request.buttons.length === 2;

  return (
    <Modal aria-label={request.title} visible transparent animationType="fade" onRequestClose={leave}>
      <View style={styles.wrap}>
        <Pressable style={styles.scrim} onPress={leave} accessibilityRole="button" accessibilityLabel="Dismiss" />
        <View accessibilityRole="alert" accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={[Type.heading, { color: Color.text }]}>
            {request.title}
          </Text>
          {!!request.message && (
            <Text style={[Type.body, { color: Color.text2 }]}>{request.message}</Text>
          )}
          <View style={[styles.actions, pair && { flexDirection: 'row' }]}>
            {request.buttons.map((button, index) => (
              <Button
                key={`${button.text}-${index}`}
                title={button.text}
                grow={pair}
                variant={
                  button.style === 'cancel'
                    ? 'secondary'
                    : button.style === 'destructive'
                      ? 'danger'
                      : 'primary'
                }
                onPress={() => resolveAlert(request.id, button)}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Space.xl },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: Color.scrim },
  dialog: {
    width: '100%',
    maxWidth: 390,
    gap: Space.sm,
    padding: 22,
    borderRadius: Radius.sheet,
    borderWidth: 1,
    borderColor: Color.line,
    backgroundColor: Color.raised,
    ...Shadow.float,
  },
  actions: { gap: Space.sm, marginTop: Space.md },
});
