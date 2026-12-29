import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Color, Radius, Type, wash, type Hue } from '../../constants/design';
import Icon, { type IconName } from '../Icon';
import { eased, type PressState, stateOf } from './web';

/** A choice in a set: a filter, an interest, a sort order. */
export function Choice({
  label,
  selected,
  onPress,
  icon,
  onRemove,
  as = 'button',
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** Shows a cross; pressing the chip removes it. */
  onRemove?: () => void;
  /** What it is part of: a set of tabs, or a group where only one can be on. */
  as?: 'button' | 'tab' | 'radio';
}) {
  const ink = selected ? Color.onIndigo : Color.text;
  return (
    <Pressable
      onPress={onRemove ?? onPress}
      accessibilityRole={as}
      {...stateOf(
        as === 'tab' ? { selected: !!selected } : as === 'radio' ? { checked: !!selected } : onRemove ? {} : { pressed: !!selected }
      )}
      accessibilityLabel={onRemove ? `Remove ${label}` : label}
      style={(state) => [
        styles.choice,
        eased,
        selected && styles.selected,
        (state as PressState).hovered && !selected && { borderColor: Color.indigoLine },
        state.pressed && { transform: [{ scale: 0.96 }] },
      ]}
    >
      {!!icon && <Icon name={icon} size={16} color={selected ? ink : Color.text2} />}
      <Text style={[Type.smallStrong, { color: ink }]}>{label}</Text>
      {!!onRemove && <Icon name="close" size={12} color={selected ? ink : Color.text3} />}
    </Pressable>
  );
}

/** A fact: a status, a tag, a quality. Not pressable. */
export function Tag({
  label,
  hue,
  icon,
  small,
}: {
  label: string;
  hue?: Hue;
  icon?: IconName;
  small?: boolean;
}) {
  const look = hue ? wash(hue) : { fill: Color.raised2, border: 'transparent', ink: Color.text2 };
  return (
    <View
      style={[
        styles.tag,
        small && styles.tagSmall,
        { backgroundColor: look.fill, borderColor: look.border },
      ]}
    >
      {!!icon && <Icon name={icon} size={small ? 12 : 14} color={look.ink} />}
      <Text style={[Type.caption, { color: look.ink, fontWeight: '600' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Color.lineStrong,
    backgroundColor: Color.raised,
  },
  selected: { backgroundColor: Color.indigo, borderColor: Color.indigo },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  tagSmall: { paddingHorizontal: 9, paddingVertical: 4 },
});
