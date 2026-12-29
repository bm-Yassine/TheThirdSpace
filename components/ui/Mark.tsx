import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G } from 'react-native-svg';

import { Color } from '../../constants/design';
import Loop from './Loop';

/**
 * The mark: three rings, and the space they share filled in.
 *
 * One drawing for every place the logo appears. It was previously copied into
 * three screens and exported once more as a white PNG, which would have been
 * invisible in Daylight.
 */
const RINGS = [
  { cx: 50, cy: 41.8 },
  { cx: 59.5, cy: 58.2 },
  { cx: 40.5, cy: 58.2 },
];
const R = 20;

export default function Mark({
  size = 48,
  ring = Color.text,
  core = Color.indigo,
  breathing = false,
}: {
  size?: number;
  ring?: string;
  core?: string;
  /** A slow rise and fall, for screens that have nothing else moving. */
  breathing?: boolean;
}) {
  // Clip ids are global to the document; two marks on a page must not share.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const drawing = (
    // Cropped to the rings, so `size` is the size of what you see.
    <Svg width={size} height={size} viewBox="16 15 68 68">
      <Defs>
        {RINGS.slice(0, 2).map((circle, index) => (
          <ClipPath id={`${id}${index}`} key={index}>
            <Circle {...circle} r={R} />
          </ClipPath>
        ))}
      </Defs>
      <G clipPath={`url(#${id}0)`}>
        <G clipPath={`url(#${id}1)`}>
          <Circle {...RINGS[2]} r={R} fill={core} />
        </G>
      </G>
      {RINGS.map((circle, index) => (
        <Circle key={index} {...circle} r={R} fill="none" stroke={ring} strokeWidth={4.5} />
      ))}
    </Svg>
  );

  return breathing ? <Loop kind="breathe">{drawing}</Loop> : <View>{drawing}</View>;
}
