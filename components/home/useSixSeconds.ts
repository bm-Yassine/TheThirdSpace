import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

import { Motion } from '../../constants/design';

/**
 * Counts down the time an activity has the screen.
 *
 * Returns how far along it is, 0 to 1. Stops where it is while `running` is
 * false and carries on from there, so holding the screen to read something
 * costs nothing. Starts again whenever `turn` changes.
 */
export const useSixSeconds = ({
  turn,
  running,
  onDone,
}: {
  turn: number;
  running: boolean;
  onDone: () => void;
}): Animated.Value => {
  const [progress] = useState(() => new Animated.Value(0));
  const reached = useRef(0);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const id = progress.addListener(({ value }) => {
      reached.current = value;
    });
    return () => progress.removeListener(id);
  }, [progress]);

  useEffect(() => {
    reached.current = 0;
    progress.setValue(0);
  }, [turn, progress]);

  useEffect(() => {
    if (!running) return;
    const countdown = Animated.timing(progress, {
      toValue: 1,
      duration: Math.max(0, (1 - reached.current) * Motion.feedHold),
      easing: Easing.linear,
      // Drives the width of a bar, which the native driver cannot.
      useNativeDriver: false,
    });
    countdown.start(({ finished }) => {
      if (finished) done.current();
    });
    return () => countdown.stop();
  }, [turn, running, progress]);

  return progress;
};
