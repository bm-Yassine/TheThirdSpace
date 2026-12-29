import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import FloatingNavigation from '../components/FloatingNavigation';
import CardsView from '../components/home/CardsView';
import DiscoverView from '../components/home/DiscoverView';
import MapView from '../components/home/MapView';
import type { ViewMode } from '../components/home/ViewSwitcher';
import { Color, Night } from '../constants/design';
import { useReducedMotion } from '../lib/motion';

const ORDER: ViewMode[] = ['discover', 'cards', 'map'];

/** What is on: one at a time, as cards, or on a map. */
export default function HomeScreen() {
  const [mode, setMode] = useState<ViewMode>('discover');
  const [rendered, setRendered] = useState<ViewMode>('discover');
  const reduced = useReducedMotion();
  // Coming back to the feed picks up where it was left.
  const place = useRef(0);
  const remember = useCallback((index: number) => {
    place.current = index;
  }, []);

  const transition = useRef(new Animated.Value(1)).current;
  const direction = useRef(0);

  const change = useCallback(
    (next: ViewMode) => {
      if (next === mode) return;
      direction.current = ORDER.indexOf(next) > ORDER.indexOf(mode) ? 1 : -1;
      setMode(next);
    },
    [mode]
  );

  // The three show the same activities, so changing between them slides a
  // little rather than cutting, as if stepping sideways.
  useEffect(() => {
    if (mode === rendered) return;
    Animated.timing(transition, {
      toValue: 0,
      duration: 130,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) return;
      setRendered(mode);
      Animated.timing(transition, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    });
  }, [mode, rendered, transition]);

  const overPhoto = rendered === 'discover';
  return (
    <View role="main" style={[styles.screen, { backgroundColor: overPhoto ? Night.ground : Color.ground }]}>
      <Animated.View
        style={{
          flex: 1,
          opacity: transition,
          transform: reduced
            ? []
            : [
                {
                  translateX: transition.interpolate({
                    inputRange: [0, 1],
                    outputRange: [direction.current * 24, 0],
                  }),
                },
              ],
        }}
      >
        {rendered === 'discover' && (
          <DiscoverView startAt={place.current} onIndex={remember} viewMode={mode} setViewMode={change} />
        )}
        {rendered === 'cards' && <CardsView viewMode={mode} setViewMode={change} />}
        {rendered === 'map' && <MapView viewMode={mode} setViewMode={change} />}
      </Animated.View>
      <FloatingNavigation activeScreen="home" overPhoto={overPhoto} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
