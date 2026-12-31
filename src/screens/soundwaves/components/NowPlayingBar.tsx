/**
 * NowPlayingBar — pinned transport: what is playing, at what frequency, and one
 * control.
 *
 * The frequency is on screen while a track is loaded, playing or paused, and
 * lights in the section hue only while there is sound.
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
import { useIsLargeType } from '../../../utils/largeType';
import { hp, wp } from '../../../utils/proportions';
import type { PlaybackStatus } from '../../../audio/audioEngine';
import {
  describeTone,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';
import { Frequency } from './Frequency';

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
  // This bar is pinned, so at the largest type sizes it gives up its last line
  // rather than the list above it.
  const showsDetail = !useIsLargeType();

  return (
    <Card>
      <View style={styles.row}>
        {hasTrack ? <Frequency track={track} size="lg" /> : null}
        <View style={styles.text}>
          <Eyebrow color={error ? colors.danger : undefined}>
            {error ? 'Playback failed' : STATUS_LABEL[status]}
          </Eyebrow>
          <Text style={styles.title} numberOfLines={2}>
            {hasTrack ? track.title : 'Pick a tone above'}
          </Text>
          {hasTrack && showsDetail ? (
            <Text style={styles.meta} numberOfLines={3}>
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
              : hasTrack
              ? `Play ${track.title}, ${describeTone(track)}`
              : 'Play selected tone'
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    minWidth: wp(88),
    gap: hp(spacing.xs),
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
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
