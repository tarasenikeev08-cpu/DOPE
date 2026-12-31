/**
 * TrackRow — one tone in the library, as a card you play.
 *
 * Frequency first, because that is what separates one tone from another, then
 * what it is for. While a track is a synthesised stand-in it says so.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, wp } from '../../../utils/proportions';
import {
  describeTone,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';
import { Frequency } from './Frequency';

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
  const section = useSection();
  const stacked = useIsLargeType();
  const stateLabel = !isActive ? null : isPlaying ? 'Playing' : 'Paused';

  return (
    <Card
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ selected: isActive, disabled }}
      accessibilityLabel={
        stateLabel
          ? `${track.title}, ${describeTone(track)}, ${stateLabel}`
          : `Play ${track.title}, ${describeTone(track)}. ${track.description}`
      }
      style={[
        styles.row,
        stacked && styles.stacked,
        isActive && { borderColor: section.ink },
      ]}
    >
      <Frequency track={track} size="sm" />

      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, isActive && { color: section.ink }]}
            numberOfLines={2}
          >
            {track.title}
          </Text>
          {track.isPlaceholder ? (
            <View style={[styles.badge, { borderColor: section.line }]}>
              <Text style={styles.badgeLabel}>Placeholder</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.description} numberOfLines={2}>
          {track.description}
        </Text>
      </View>

      {stateLabel ? <Eyebrow>{stateLabel}</Eyebrow> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    // Always there, so a row does not grow when it becomes the active one.
    borderWidth: 1,
    borderColor: colors.transparent,
  },
  stacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  text: {
    flexGrow: 1,
    flexShrink: 1,
    gap: hp(spacing.xs),
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    rowGap: hp(spacing.xs),
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: wp(spacing.sm),
    paddingVertical: hp(spacing.xs),
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  badgeLabel: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.medium,
  },
  description: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
});
