import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Motion } from '../../constants/design';
import { useReducedMotion } from '../../lib/motion';
import { web } from './web';

type Props = { children: React.ReactNode; index?: number; style?: StyleProp<ViewStyle> };

/** Capped, so a long list is never slow to read. */
const delayFor = (index: number) => Math.min(index, 6) * 45;

/**
 * Settles its children into place when they first appear.
 *
 * `index` staggers a list so it arrives as a sequence rather than a slab. In a
 * browser it is CSS, for the reason given in ./Loop.
 */
export default function Enter(props: Props) {
  const reduced = useReducedMotion();
  const { children, index = 0, style } = props;
  if (reduced) return <View style={style}>{children}</View>;
  if (Platform.OS === 'web') {
    return <View style={[style, styles.enter, web({ animationDelay: `${delayFor(index)}ms` })]}>{children}</View>;
  }
  return <NativeEnter {...props} />;
}

function NativeEnter({ children, index = 0, style }: Props) {
  const [value] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(value, {
      toValue: 1,
      duration: Motion.slow,
      delay: delayFor(index),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [value, index]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: value,
          transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  enter: {
    ...web({
      animationKeyframes: [
        { from: { opacity: 0, transform: 'translateY(14px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      ],
      animationDuration: `${Motion.slow}ms`,
      animationTimingFunction: 'cubic-bezier(.2,.7,.3,1)',
      // Hidden while it waits its turn, and nothing left behind afterwards: a
      // transform that stays would trap anything fixed or layered inside.
      animationFillMode: 'backwards',
    }),
  },
});
