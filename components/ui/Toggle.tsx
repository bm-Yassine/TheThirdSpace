import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Color } from '../../constants/design';
import { eased, stateOf } from './web';

/** On or off. */
export default function Toggle({
  value,
  onChange,
  label,
  disabled,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      {...stateOf({ checked: value, disabled })}
      accessibilityLabel={label}
      hitSlop={10}
      style={[styles.track, eased, value && { backgroundColor: Color.indigo }, disabled && { opacity: 0.5 }]}
    >
      <View style={[styles.thumb, eased, value && styles.on]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 52, height: 31, borderRadius: 16, padding: 3, backgroundColor: Color.lineStrong },
  thumb: { width: 25, height: 25, borderRadius: 13, backgroundColor: Color.raised },
  on: { transform: [{ translateX: 21 }] },
});
