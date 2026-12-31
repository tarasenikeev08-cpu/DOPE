/**
 * TrackRow — one tone in the library: its name, its frequency, how it plays.
 *
 * The last two are columns with their own widths, set against the right margin,
 * so they line up down the list whatever each one says. The loaded track is
 * named in the section's hue AND set heavier, and a screen reader is told.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography, useSection } from '../../../theme';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import {
  describeTone,
  toneWithUnit,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';

export type TrackRowProps = {
  track: SoundwaveTrack;
  /** The first row has no line above it. */
  isFirst: boolean;
  isActive: boolean;
  isPlaying: boolean;
  onPress: () => void;
  disabled?: boolean;
};

export function TrackRow({
  track,
  isFirst,
  isActive,
  isPlaying,
  onPress,
  disabled,
}: TrackRowProps) {
  const section = useSection();
  const stacked = useIsLargeType();
  const tone = describeTone(track);

  return (
    <Pressable
      testID="track-row"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive, disabled }}
      accessibilityLabel={
        isActive
          ? `${track.title}, ${tone}, ${isPlaying ? 'Playing' : 'Paused'}`
          : `Play ${track.title}, ${tone}. ${track.description}`
      }
      style={({ pressed }) => [
        styles.row,
        stacked && styles.stacked,
        !isFirst && styles.divided,
        pressed && { backgroundColor: section.cardPressed },
      ]}
    >
      <Text
        style={[
          styles.title,
          stacked ? null : styles.titleBeside,
          isActive && [styles.titleActive, { color: section.ink }],
        ]}
        numberOfLines={2}
      >
        {track.title}
      </Text>
      <View style={styles.facts}>
        <Text style={[styles.fact, stacked ? null : styles.tone]}>
          {toneWithUnit(track)}
        </Text>
        <Text style={[styles.fact, stacked ? null : styles.length]}>
          {track.loop ? 'Loop' : 'Once'}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchHeight(64),
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(spacing.md),
    paddingVertical: hp(spacing.sm),
  },
  /** At the largest type sizes the figures go under the name. */
  stacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: hp(spacing.xs),
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
  },
  titleBeside: {
    flex: 1,
  },
  titleActive: {
    fontWeight: typography.fontWeight.semibold,
  },
  facts: {
    flexDirection: 'row',
    gap: wp(spacing.md),
  },
  fact: {
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.label),
    textAlign: 'right',
    ...typography.tabularNums,
  },
  tone: {
    minWidth: wp(56),
  },
  length: {
    minWidth: wp(36),
  },
});
