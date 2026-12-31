/**
 * Frequency — the numeral with a small HZ label above it.
 *
 * The same pairing as every other number in the app. A track without one pitch
 * gets an em dash, never a stand-in number.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { Stat } from '../../../components/Stat';
import {
  toneNumeral,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';
import { colors } from '../../../theme';
import { wp } from '../../../utils/proportions';

type FrequencyProps = {
  track: SoundwaveTrack;
  size: 'lg' | 'sm';
};

export function Frequency({ track, size }: FrequencyProps) {
  return (
    <Stat
      label="Hz"
      value={toneNumeral(track)}
      size={size}
      valueColor={track.toneHz === null ? colors.textMuted : undefined}
      style={size === 'lg' ? styles.lg : styles.sm}
    />
  );
}

const styles = StyleSheet.create({
  // Wide enough for four digits, so titles line up down the list.
  sm: {
    minWidth: wp(56),
  },
  lg: {
    minWidth: wp(88),
  },
});
