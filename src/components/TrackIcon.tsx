/**
 * TrackIcon — a tone's picture, in a rounded square.
 *
 * The square is always neutral. The lines take the Sound hue while the track is
 * playing, and only then.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { TrackIconName } from '../audio/soundwaveLibrary';
import { colors, radius, sections } from '../theme';
import { wp } from '../utils/proportions';

/** Each in a 24 box, drawn with a 1.75 line. */
const SHAPES: Record<TrackIconName, (color: string) => React.ReactNode> = {
  target: color => (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Circle cx={12} cy={12} r={4.5} />
      <Circle cx={12} cy={12} r={1} fill={color} />
    </>
  ),
  waves: () => (
    <>
      <Path d="M3 8 C5.25 5 7.5 5 9.75 8 S14.25 11 16.5 8 S19.5 5.5 21 6.5" />
      <Path d="M3 13 C5.25 10 7.5 10 9.75 13 S14.25 16 16.5 13 S19.5 10.5 21 11.5" />
      <Path d="M3 18 C5.25 15 7.5 15 9.75 18 S14.25 21 16.5 18 S19.5 15.5 21 16.5" />
    </>
  ),
  horizon: () => (
    <>
      <Path d="M6.5 15 A5.5 5.5 0 0 1 17.5 15" />
      <Path d="M3 15 H21 M7 19 H17" />
      <Path d="M12 4 V6 M4.9 7.9 L6.3 9.3 M19.1 7.9 L17.7 9.3" />
    </>
  ),
  moon: () => (
    <Path d="M19.5 14.5 A8 8 0 1 1 9.5 4.5 A6.5 6.5 0 0 0 19.5 14.5 Z" />
  ),
};

export type TrackIconProps = {
  name: TrackIconName;
  isPlaying: boolean;
  /** The square's side at 390 wide. */
  size?: number;
  /** On a #1C1C1E card the square is one step lighter, or it would vanish. */
  raised?: boolean;
};

export function TrackIcon({
  name,
  isPlaying,
  size = 40,
  raised = false,
}: TrackIconProps) {
  const side = wp(size);
  const color = isPlaying ? sections.sound.ink : colors.textSecondary;
  return (
    <View
      testID="track-icon"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.square,
        { width: side, height: side },
        raised && styles.raised,
      ]}
    >
      <Svg
        width={side * 0.55}
        height={side * 0.55}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {SHAPES[name](color)}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  square: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  raised: {
    backgroundColor: colors.track,
  },
});
