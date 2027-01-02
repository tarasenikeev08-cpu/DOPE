/**
 * TrackRow — one tone in the library. Tapping it plays it, there and then.
 *
 * Its name leads. What it is for and its frequency follow in one quiet line,
 * because the frequency tells two tones apart but is not how anyone picks one.
 * The glyph on the right is what a tap will do.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlayGlyph } from '../../../components/PlayGlyph';
import { TrackIcon } from '../../../components/TrackIcon';
import { colors, radius, spacing, typography } from '../../../theme';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import {
  describeTone,
  toneLabel,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';

export type TrackRowProps = {
  track: SoundwaveTrack;
  isActive: boolean;
  isPlaying: boolean;
  onPress: () => void;
  disabled?: boolean;
};

export function TrackRow({
  track,
  isActive,
  isPlaying,
  onPress,
  disabled,
}: TrackRowProps) {
  const isLargeType = useIsLargeType();
  const tone = describeTone(track);
  const subtitle = [track.description, toneLabel(track)]
    .filter(part => part !== null)
    .join(' · ');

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
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <TrackIcon name={track.icon} isPlaying={isPlaying} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={isLargeType ? 2 : 1}>
          {track.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={isLargeType ? 4 : 1}>
          {subtitle}
        </Text>
      </View>
      <PlayGlyph isPlaying={isPlaying} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchHeight(64),
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(spacing.tile),
    paddingVertical: hp(spacing.sm),
    borderRadius: radius.sm,
  },
  pressed: {
    opacity: 0.6,
  },
  text: {
    flex: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.rowTitle),
    fontWeight: typography.fontWeight.semibold,
  },
  subtitle: {
    marginTop: hp(spacing.xs) / 2,
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.rowDetail),
    ...typography.tabularNums,
  },
});
