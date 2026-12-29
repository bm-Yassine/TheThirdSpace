import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Color } from '../../constants/design';
import { MARK_BOX, MARK_CORE, MARK_RINGS } from '../../constants/mark';
import Loop from './Loop';

/** The mark: three rings, and the space they share filled in. */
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
  const drawing = (
    // Cropped to the rings, so `size` is the size of what you see.
    <Svg width={size} height={size} viewBox={MARK_BOX}>
      <Path d={MARK_CORE} fill={core} />
      {MARK_RINGS.map((path) => (
        <Path key={path} d={path} fill={ring} fillRule="evenodd" />
      ))}
    </Svg>
  );

  return breathing ? <Loop kind="breathe">{drawing}</Loop> : <View>{drawing}</View>;
}
