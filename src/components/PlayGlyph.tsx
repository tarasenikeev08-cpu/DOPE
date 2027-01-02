/**
 * PlayGlyph — play or pause, drawn rather than typed.
 *
 * The ▶/⏸ characters render differently across platforms and sometimes as
 * colour emoji. Purely visual: whatever it sits in says what it does.
 */
import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '../theme';
import { wp } from '../utils/proportions';

const SIZE = wp(22);

/** Both in a 24 box, balanced on its middle. */
export function PlayGlyph({ isPlaying }: { isPlaying: boolean }) {
  const color = colors.textPrimary;
  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24">
      {isPlaying ? (
        <>
          <Rect x={6} y={4} width={4} height={16} rx={2} fill={color} />
          <Rect x={14} y={4} width={4} height={16} rx={2} fill={color} />
        </>
      ) : (
        // A triangle balances on its centroid, a third of the way along.
        <Path
          d="M7.5 4.5 L20.5 12 L7.5 19.5 Z"
          fill={color}
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}
