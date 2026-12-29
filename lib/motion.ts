import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the person has asked their device for less movement.
 *
 * Loops, slides and springs are switched off when it is on; a change of
 * opacity is kept, because it still explains what happened.
 */
export const useReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => alive && setReduced(!!value))
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) =>
      setReduced(!!value)
    );
    return () => {
      alive = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
};
