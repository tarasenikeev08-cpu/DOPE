/**
 * TrackRow — one tone in the library.
 *
 * Shows what the tone is FOR rather than how it works: the real frequencies
 * are still to be specified, and a number nobody has chosen yet would be
 * worse than no number. While a track is a synthesised stand-in it says so.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import type { SoundwaveTrack } from '../../../audio/soundwaveLibrary';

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
  const stateLabel = !isActive ? null : isPlaying ? 'Playing' : 'Paused';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive, disabled }}
      accessibilityLabel={
        stateLabel
          ? `${track.title}, ${stateLabel}`
          : `Play ${track.title}. ${track.description}`
      }
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text
            style={[styles.title, isActive && styles.titleActive]}
            numberOfLines={2}
          >
            {track.title}
          </Text>
          {track.isPlaceholder ? (
            <View style={styles.badge}>
              <Text style={styles.badgeLabel}>Placeholder</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.description} numberOfLines={2}>
          {track.description}
        </Text>
      </View>

      {stateLabel ? (
        <Text style={styles.state}>{stateLabel.toUpperCase()}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchHeight(62),
    paddingVertical: hp(8),
  },
  rowPressed: {
    opacity: 0.7,
  },
  text: {
    flex: 1,
    gap: hp(3),
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
    flexShrink: 1,
  },
  titleActive: {
    color: colors.accentBright,
  },
  badge: {
    paddingHorizontal: wp(6),
    paddingVertical: hp(2),
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSunken,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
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
  state: {
    color: colors.accent,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.wide,
  },
});
