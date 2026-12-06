/**
 * NowPlayingBar — pinned transport: what is playing, and one control.
 *
 * The control is a labelled button rather than a glyph. A ▶/⏸ pair renders
 * inconsistently across platforms (and sometimes as colour emoji), and the
 * label is what a screen reader should say anyway.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { PlaybackStatus } from '../../../audio/audioEngine';
import type { SoundwaveTrack } from '../../../audio/soundwaveLibrary';

export type NowPlayingBarProps = {
  track: SoundwaveTrack | null;
  status: PlaybackStatus;
  error: string | null;
  onToggle: () => void;
  disabled?: boolean;
};

const STATUS_LABEL: Record<PlaybackStatus, string> = {
  idle: 'Nothing playing',
  loading: 'Loading…',
  playing: 'Playing',
  paused: 'Paused',
  error: 'Playback failed',
};

export function NowPlayingBar({
  track,
  status,
  error,
  onToggle,
  disabled,
}: NowPlayingBarProps) {
  const isPlaying = status === 'playing';
  const hasTrack = track !== null;

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.text}>
          <Eyebrow color={error ? colors.danger : undefined}>
            {error ? 'Playback failed' : STATUS_LABEL[status]}
          </Eyebrow>
          <Text style={styles.title} numberOfLines={1}>
            {hasTrack ? track.title : 'Pick a tone below'}
          </Text>
          {hasTrack ? (
            <Text style={styles.meta} numberOfLines={1}>
              {isPlaying
                ? 'Keeps playing when you lock the screen'
                : track.description}
            </Text>
          ) : null}
        </View>

        <Button
          label={isPlaying ? 'Pause' : 'Play'}
          onPress={onToggle}
          disabled={disabled || !hasTrack}
          style={styles.control}
          accessibilityLabel={
            isPlaying
              ? `Pause ${track?.title ?? ''}`
              : `Play ${track?.title ?? 'selected tone'}`
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    gap: hp(3),
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  meta: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  control: {
    minWidth: wp(92),
  },
});
