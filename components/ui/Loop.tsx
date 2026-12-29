import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from '../../lib/motion';
import { web } from './web';

/**
 * Movement that never ends: something floating, something turning.
 *
 * In a browser this is a CSS animation, which the compositor runs by itself.
 * React Native's own Animated has no native driver there and falls back to
 * running a script on every frame, for as long as the page is open.
 */
type Kind = 'float' | 'breathe' | 'spin';

const MOTION: Record<Kind, { duration: number; to: string | number; alternate: boolean }> = {
  float: { duration: 2200, to: -7, alternate: true },
  breathe: { duration: 2600, to: -6, alternate: true },
  spin: { duration: 1100, to: '360deg', alternate: false },
};

type Props = {
  kind: Kind;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
} & Pick<React.ComponentProps<typeof View>, 'accessibilityRole' | 'accessibilityLabel'>;

export default function Loop(props: Props) {
  const reduced = useReducedMotion();
  const { kind, style, children, ...rest } = props;
  if (reduced) {
    return (
      <View style={style} {...rest}>
        {children}
      </View>
    );
  }
  if (Platform.OS === 'web') {
    return (
      <View style={[style, styles[kind]]} {...rest}>
        {children}
      </View>
    );
  }
  return <NativeLoop {...props} />;
}

function NativeLoop({ kind, style, children, ...rest }: Props) {
  const [value] = useState(() => new Animated.Value(0));
  const { duration, to, alternate } = MOTION[kind];

  useEffect(() => {
    const easing = alternate ? Easing.inOut(Easing.ease) : Easing.linear;
    const there = Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true });
    const back = Animated.timing(value, { toValue: 0, duration, easing, useNativeDriver: true });
    const loop = Animated.loop(alternate ? Animated.sequence([there, back]) : there);
    loop.start();
    return () => loop.stop();
  }, [value, duration, alternate]);

  const transform =
    kind === 'spin'
      ? [{ rotate: value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', String(to)] }) }]
      : [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, Number(to)] }) }];
  return (
    <Animated.View style={[style, { transform }]} {...rest}>
      {children}
    </Animated.View>
  );
}

const forever = (kind: Kind) => {
  const { duration, to, alternate } = MOTION[kind];
  return web({
    animationKeyframes: [
      kind === 'spin'
        ? { from: { transform: 'rotate(0deg)' }, to: { transform: `rotate(${to})` } }
        : { from: { transform: 'translateY(0)' }, to: { transform: `translateY(${to}px)` } },
    ],
    animationDuration: `${duration}ms`,
    animationIterationCount: 'infinite',
    animationDirection: alternate ? 'alternate' : 'normal',
    animationTimingFunction: alternate ? 'ease-in-out' : 'linear',
  });
};

const styles = StyleSheet.create({
  float: { ...forever('float') },
  breathe: { ...forever('breathe') },
  spin: { ...forever('spin') },
});
