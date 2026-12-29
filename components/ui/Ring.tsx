import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Color, Night } from '../../constants/design';
import Loop from './Loop';

/**
 * The ring: one shape for everything that fills up.
 *
 * Three arcs, one per hue, filling in turn. It is the level around an avatar,
 * the six seconds an activity holds the feed, and the loader.
 */
const R = 44;
const CIRCUMFERENCE = 2 * Math.PI * R;
const SEGMENT = CIRCUMFERENCE / 3;
const GAP = 14;
const ARC = SEGMENT - GAP;

export default function Ring({
  progress,
  size = 64,
  thickness = 6,
  overPhoto = false,
  children,
}: {
  /** 0 to 1. */
  progress: number;
  size?: number;
  thickness?: number;
  overPhoto?: boolean;
  children?: React.ReactNode;
}) {
  const hues = overPhoto
    ? [Night.coral, Night.indigo, Night.mint]
    : [Color.coral, Color.indigo, Color.mint];
  const track = overPhoto ? Night.lineStrong : Color.lineStrong;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={styles.turned}>
        {hues.map((hue, index) => {
          const filled = Math.max(0, Math.min(1, clamped * 3 - index));
          const offset = -(index * SEGMENT + GAP / 2);
          return (
            <React.Fragment key={index}>
              <Circle
                cx={50}
                cy={50}
                r={R}
                fill="none"
                stroke={track}
                strokeWidth={thickness}
                strokeLinecap="round"
                strokeDasharray={`${ARC} ${CIRCUMFERENCE}`}
                strokeDashoffset={offset}
              />
              {filled > 0 && (
                <Circle
                  cx={50}
                  cy={50}
                  r={R}
                  fill="none"
                  stroke={hue}
                  strokeWidth={thickness}
                  strokeLinecap="round"
                  strokeDasharray={`${Math.max(ARC * filled, 0.01)} ${CIRCUMFERENCE}`}
                  strokeDashoffset={offset}
                />
              )}
            </React.Fragment>
          );
        })}
      </Svg>
      {!!children && <View style={styles.center}>{children}</View>}
    </View>
  );
}

/** Waiting for something. The ring turning, or standing still if motion is reduced. */
export function Loader({ size = 34, overPhoto = false }: { size?: number; overPhoto?: boolean }) {
  return (
    <Loop kind="spin" accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ width: size, height: size }}>
      <Ring progress={1} size={size} thickness={9} overPhoto={overPhoto} />
    </Loop>
  );
}

const styles = StyleSheet.create({
  turned: { transform: [{ rotate: '-90deg' }] },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
