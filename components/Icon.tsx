import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { Color } from '../constants/design';
import { GLYPHS, type IconName } from './glyphs';

export type { IconName } from './glyphs';

/**
 * An icon from the app's own set. See ./glyphs for how they are drawn.
 *
 * Decorative by default: the control around it carries the label. Give it one
 * only when it stands alone and says something nothing next to it does.
 */
export default function Icon({
  name,
  size = 20,
  color = Color.text,
  filled = false,
  strokeWidth = 2.5,
  label,
}: {
  name: IconName;
  size?: number;
  color?: string;
  /** Fills the outline, for a saved heart or a scored star. */
  filled?: boolean;
  strokeWidth?: number;
  label?: string;
}) {
  const glyph = GLYPHS[name];
  const fill = filled && glyph.solid ? color : 'none';

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
    >
      {glyph.d?.map((d) => (
        <Path
          key={d}
          d={d}
          fill={fill}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {glyph.c?.map(([cx, cy, r]) => (
        <Circle key={`${cx}-${cy}-${r}`} cx={cx} cy={cy} r={r} fill={fill} stroke={color} strokeWidth={strokeWidth} />
      ))}
      {glyph.dots?.map(([cx, cy, r]) => (
        <Circle key={`dot-${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={color} />
      ))}
    </Svg>
  );
}
