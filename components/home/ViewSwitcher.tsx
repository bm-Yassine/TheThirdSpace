import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Color, Glass, Night, backdropBlur } from '../../constants/design';
import Icon, { type IconName } from '../Icon';
import { eased, stateOf } from '../ui/web';

export type ViewMode = 'discover' | 'cards' | 'map';

const MODES: { id: ViewMode; icon: IconName; label: string }[] = [
  { id: 'discover', icon: 'tall', label: 'One at a time' },
  { id: 'cards', icon: 'wide', label: 'Cards' },
  { id: 'map', icon: 'pin', label: 'Map' },
];

/** The three ways of looking at what is on. Over a photo only in the first. */
export default function ViewSwitcher({
  mode,
  onChange,
  vertical = false,
}: {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
  vertical?: boolean;
}) {
  const overPhoto = mode === 'discover';
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.wrap, overPhoto ? Glass.panel : styles.onPage, vertical && { flexDirection: 'column' }]}
    >
      {MODES.map((item) => {
        const on = item.id === mode;
        return (
          <Pressable
            key={item.id}
            onPress={() => onChange(item.id)}
            accessibilityRole="tab"
            {...stateOf({ selected: on })}
            accessibilityLabel={item.label}
            style={({ pressed }) => [styles.button, eased, on && { backgroundColor: overPhoto ? Night.text : Color.indigo }, pressed && { opacity: 0.7 }]}
          >
            <Icon
              name={item.icon}
              size={18}
              color={overPhoto ? (on ? Night.onAccent : Night.text) : on ? Color.onIndigo : Color.text}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 2, padding: 4, borderRadius: 999 },
  button: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  onPage: { borderWidth: 1, borderColor: Color.navLine, backgroundColor: Color.navFill, ...backdropBlur(14) },
});
