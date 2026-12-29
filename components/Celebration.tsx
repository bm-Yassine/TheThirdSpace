import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { Night, Space, Type } from '../constants/design';
import { MARK, MARK_CENTRES, MARK_CORE, MARK_RINGS } from '../constants/mark';
import { formatEventDateTime } from '../lib/eventTime';
import { useReducedMotion } from '../lib/motion';
import type { AttendeeStatus, Event } from '../lib/types';
import Button from './ui/Button';

export type Moment = { event: Event; status: AttendeeStatus };

const HUES = [Night.coral, Night.indigo, Night.mint];
const SIZE = 118;
/** One ring of the mark fills SIZE, so everything else follows from it. */
const RING = MARK.radius * 2 + MARK.thick;
const SCALE = SIZE / RING;
const CORE = MARK.radius * 1.5;
const boxAround = (x: number, y: number, side: number) => `${x - side / 2} ${y - side / 2} ${side} ${side}`;
/** Where each ring rests, as in the mark: around a shared centre. */
const REST = MARK_CENTRES.map(({ x, y }) => ({ x: (x - MARK.x) * SCALE, y: (y - MARK.y) * SCALE }));
const SPARKS = Array.from({ length: 18 }, (_, index) => {
  const angle = (index / 18) * Math.PI * 2 + (index % 2) * 0.17;
  const reach = 118 + (index % 3) * 34;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, hue: HUES[index % 3], size: 6 + (index % 3) * 3 };
});

const SAY: Record<AttendeeStatus, { title: string; body: (event: Event) => string }> = {
  confirmed: { title: 'You’re in', body: (event) => `${event.title}, ${formatEventDateTime(event)}` },
  pending: { title: 'Asked', body: () => 'The host will let you know. You’ll hear the moment they do.' },
  waitlisted: { title: 'You’re next in line', body: () => 'If a place opens up it’s yours, and we’ll tell you.' },
  declined: { title: '', body: () => '' },
};

/**
 * The moment someone joins: the mark's three rings come in from the edges and
 * meet, and the space they share lights up.
 */
export default function Celebration({ moment, onDone }: { moment: Moment; onDone: () => void }) {
  const reduced = useReducedMotion();
  const meet = useRef(new Animated.Value(0)).current;
  const light = useRef(new Animated.Value(0)).current;
  const words = useRef(new Animated.Value(0)).current;
  const confirmed = moment.status === 'confirmed';

  useEffect(() => {
    const to = (value: Animated.Value, duration: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: true });
    Animated.sequence([
      Animated.timing(meet, { toValue: 1, duration: 560, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }),
      Animated.parallel([to(light, 620), to(words, 320)]),
    ]).start();
  }, [meet, light, words]);

  const say = SAY[moment.status];
  // Joined from its own page: there is nowhere further to go.
  const pathname = usePathname();
  const { eventId } = useGlobalSearchParams();
  const alreadyThere = pathname === '/activity_detail' && String(eventId) === String(moment.event.id);
  const open = () => {
    onDone();
    router.push({ pathname: '/activity_detail', params: { eventId: String(moment.event.id) } });
  };

  return (
    <Modal aria-label={say.title} visible transparent animationType="fade" onRequestClose={onDone}>
      {/* Pressing anywhere closes it. The buttons inside are what a keyboard or screen reader uses. */}
      <Pressable style={styles.screen} onPress={onDone} tabIndex={-1}>
        <View style={styles.stage}>
          {confirmed &&
            !reduced &&
            SPARKS.map((spark, index) => (
              <Animated.View
                key={index}
                style={[
                  styles.spark,
                  {
                    width: spark.size,
                    height: spark.size,
                    borderRadius: spark.size,
                    backgroundColor: spark.hue,
                    opacity: light.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                    transform: [
                      { translateX: light.interpolate({ inputRange: [0, 1], outputRange: [0, spark.x] }) },
                      { translateY: light.interpolate({ inputRange: [0, 1], outputRange: [0, spark.y] }) },
                    ],
                  },
                ]}
              />
            ))}
          {confirmed && (
            <Animated.View
              style={[
                styles.core,
                {
                  opacity: light.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
                  transform: [{ scale: light.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.2, 1.25, 1] }) }],
                },
              ]}
            >
              <Svg width="100%" height="100%" viewBox={boxAround(MARK.x, MARK.y, CORE)}>
                <Path d={MARK_CORE} fill={Night.text} />
              </Svg>
            </Animated.View>
          )}
          {REST.map((rest, index) => (
            <Animated.View
              key={index}
              style={[
                styles.ring,
                {
                  opacity: meet.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                  transform: reduced
                    ? [{ translateX: rest.x }, { translateY: rest.y }]
                    : [
                        { translateX: meet.interpolate({ inputRange: [0, 1], outputRange: [rest.x * 8, rest.x] }) },
                        { translateY: meet.interpolate({ inputRange: [0, 1], outputRange: [rest.y * 7, rest.y] }) },
                      ],
                },
              ]}
            >
              <Svg width="100%" height="100%" viewBox={boxAround(MARK_CENTRES[index].x, MARK_CENTRES[index].y, RING)}>
                <Path d={MARK_RINGS[index]} fill={HUES[index]} fillRule="evenodd" />
              </Svg>
            </Animated.View>
          ))}
        </View>

        <Animated.View accessibilityLiveRegion="polite" style={[styles.words, { opacity: words }]}>
          <Text style={[Type.hero, styles.center]}>{say.title}</Text>
          <Text style={[Type.body, styles.center, { color: Night.text2 }]}>{say.body(moment.event)}</Text>
          <View style={styles.actions}>
            {alreadyThere ? (
              <Button title="Done" variant="light" onPress={onDone} />
            ) : (
              <>
                <Button title="See the details" variant="light" onPress={open} />
                <Button title="Keep looking" variant="glass" onPress={onDone} />
              </>
            )}
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 34,
    padding: Space.xl,
    backgroundColor: 'rgba(6,8,15,0.93)',
  },
  stage: { width: 240, height: 230, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: SIZE, height: SIZE },
  core: { position: 'absolute', width: CORE * SCALE, height: CORE * SCALE },
  spark: { position: 'absolute' },
  words: { alignItems: 'center', gap: 8, maxWidth: 380 },
  center: { textAlign: 'center', color: Night.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 18 },
});
