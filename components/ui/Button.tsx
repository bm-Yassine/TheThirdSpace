import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Color, Glass, Night, Radius, TouchTarget, Type } from '../../constants/design';
import Icon, { type IconName } from '../Icon';
import { Loader } from './Ring';
import { eased, web, type PressState } from './web';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'glass' | 'light' | 'joined';

const LOOK: Record<Variant, { box: ViewStyle; ink: string }> = {
  /** The one thing to do here. */
  primary: { box: { backgroundColor: Color.indigo }, ink: Color.onIndigo },
  secondary: {
    box: { backgroundColor: Color.raised, borderWidth: 1, borderColor: Color.lineStrong },
    ink: Color.text,
  },
  quiet: { box: { backgroundColor: 'transparent' }, ink: Color.indigoInk },
  danger: {
    box: { backgroundColor: Color.dangerWash, borderWidth: 1, borderColor: Color.dangerLine },
    ink: Color.dangerInk,
  },
  /** Over photography. */
  glass: { box: Glass.control, ink: Night.text },
  light: { box: { backgroundColor: Night.indigo }, ink: Night.onAccent },
  joined: { box: { backgroundColor: Night.mint }, ink: Night.onAccent },
};

export default function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  iconFilled,
  size = 'md',
  busy = false,
  disabled = false,
  grow = false,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: IconName;
  iconFilled?: boolean;
  size?: 'sm' | 'md';
  busy?: boolean;
  disabled?: boolean;
  /** Take the row's remaining width. */
  grow?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const look = LOOK[variant];
  const small = size === 'sm';
  const off = disabled || busy;

  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: off, busy }}
      style={(state) => {
        const { pressed, hovered } = state as PressState;
        return [
          styles.box,
          small && styles.small,
          look.box,
          eased,
          grow && { flex: 1 },
          hovered && !off && web({ filter: 'brightness(1.07)' }),
          pressed && styles.pressed,
          off && styles.off,
          style,
        ];
      }}
    >
      {busy ? (
        <Loader size={20} />
      ) : (
        <View style={styles.inside}>
          {!!icon && <Icon name={icon} size={small ? 15 : 18} color={look.ink} filled={iconFilled} />}
          <Text style={[small ? Type.smallStrong : Type.button, { color: look.ink }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** A round control holding only an icon, so it always needs a label. */
export function IconButton({
  name,
  label,
  onPress,
  size = 42,
  tone = 'surface',
  color,
  filled,
  disabled,
  badge,
}: {
  name: IconName;
  label: string;
  onPress?: () => void;
  size?: number;
  tone?: 'surface' | 'plain' | 'glass' | 'mint' | 'danger' | 'indigo';
  color?: string;
  filled?: boolean;
  disabled?: boolean;
  badge?: number;
}) {
  const box: ViewStyle = {
    surface: { backgroundColor: Color.raised, borderWidth: 1, borderColor: Color.line },
    plain: { backgroundColor: 'transparent' },
    glass: Glass.control,
    mint: { backgroundColor: Color.mint },
    danger: { backgroundColor: Color.dangerWash, borderWidth: 1, borderColor: Color.dangerLine },
    indigo: { backgroundColor: Color.indigo },
  }[tone];
  const ink =
    color ??
    { surface: Color.text2, plain: Color.text, glass: Night.text, mint: Color.onMint, danger: Color.dangerInk, indigo: Color.onIndigo }[tone];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} new` : label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={(state) => [
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        box,
        eased,
        (state as PressState).hovered && web({ filter: 'brightness(1.08)' }),
        state.pressed && styles.pressed,
        disabled && styles.off,
      ]}
    >
      <Icon name={name} size={Math.round(size * 0.45)} color={ink} filled={filled} />
      {!!badge && <CountDot count={badge} />}
    </Pressable>
  );
}

/** How many new things are behind a control. */
export function CountDot({ count }: { count: number }) {
  return (
    <View style={styles.dot} pointerEvents="none">
      <Text style={styles.dotText}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: TouchTarget.comfortable,
    paddingHorizontal: 20,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { minHeight: 36, paddingHorizontal: 15 },
  inside: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  off: { opacity: 0.45 },
  dot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: Color.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { ...Type.caption, fontSize: 11, lineHeight: 14, fontWeight: '700', color: Color.onCoral },
});
