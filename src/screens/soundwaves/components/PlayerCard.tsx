/**
 * PlayerCard — what is loaded, at what frequency, for how long, and one control.
 *
 * Everything in it is on the card's centre line, with the same space above the
 * waveform as below the button.
 *
 * THE TIME IS HOW LONG IT HAS PLAYED. There is no total beside it because a
 * looping tone has none, and it says "Loop" instead of making one up.
 *
 * The control is a glyph drawn here rather than ▶/⏸ characters, which render
 * differently across platforms and sometimes as colour emoji. Its label is what
 * a screen reader says.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Card } from '../../../components/Card';
import { Headline } from '../../../components/Headline';
import {
  elapsedAt,
  type PlaybackSnapshot,
} from '../../../audio/playbackController';
import {
  describeTone,
  toneNumeral,
  type SoundwaveTrack,
} from '../../../audio/soundwaveLibrary';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { formatElapsed } from '../../../utils/formatDuration';
import { hp, wp } from '../../../utils/proportions';
import { Waveform } from './Waveform';

const CONTROL = wp(56);
const GLYPH = wp(24);

/** Both glyphs in a 24 box, balanced on its middle. */
function Glyph({ isPlaying }: { isPlaying: boolean }) {
  return (
    <Svg width={GLYPH} height={GLYPH} viewBox="0 0 24 24">
      {isPlaying ? (
        <>
          <Rect x={6} y={4} width={4} height={16} rx={2} fill={colors.onFill} />
          <Rect
            x={14}
            y={4}
            width={4}
            height={16}
            rx={2}
            fill={colors.onFill}
          />
        </>
      ) : (
        // A triangle balances on its centroid, a third of the way along.
        <Path
          d="M7.5 4.5 L20.5 12 L7.5 19.5 Z"
          fill={colors.onFill}
          stroke={colors.onFill}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}

/** Ticks once a second, but only while there is something to count and see. */
function useElapsedMs(snapshot: PlaybackSnapshot, nowMs: () => number): number {
  const [now, setNow] = useState(nowMs);
  const isCounting = useIsFocused() && snapshot.playingSinceMs !== null;
  useEffect(() => {
    if (!isCounting) {
      return;
    }
    setNow(nowMs());
    const timer = setInterval(() => setNow(nowMs()), 1000);
    return () => clearInterval(timer);
  }, [isCounting, nowMs]);
  return elapsedAt(snapshot, now);
}

export type PlayerCardProps = {
  track: SoundwaveTrack;
  snapshot: PlaybackSnapshot;
  nowMs: () => number;
  onToggle: () => void;
  disabled?: boolean;
};

export function PlayerCard({
  track,
  snapshot,
  nowMs,
  onToggle,
  disabled = false,
}: PlayerCardProps) {
  const section = useSection();
  const isPlaying = snapshot.status === 'playing';
  const elapsed = formatElapsed(useElapsedMs(snapshot, nowMs));
  const tone = describeTone(track);
  const state =
    snapshot.status === 'loading'
      ? 'Loading…'
      : `${elapsed}${track.loop ? ' · Loop' : ''}`;

  return (
    <Card testID="player-card" style={styles.card}>
      <Waveform isPlaying={isPlaying} />

      <Text style={styles.title}>{track.title}</Text>
      <Headline
        centred
        value={toneNumeral(track)}
        label="Hz"
        accessibilityLabel={tone}
        style={styles.tone}
      />
      <Text
        style={[styles.meta, snapshot.error ? styles.error : null]}
        accessibilityLabel={
          snapshot.error ??
          (snapshot.status === 'loading' ? 'Loading' : `Played for ${elapsed}`)
        }
      >
        {snapshot.error ?? state}
      </Text>

      <Pressable
        testID="player-control"
        onPress={onToggle}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={
          isPlaying ? `Pause ${track.title}` : `Play ${track.title}, ${tone}`
        }
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.control,
          { backgroundColor: section.fill },
          pressed && styles.controlPressed,
          disabled && { backgroundColor: section.cardPressed },
        ]}
      >
        <Glyph isPlaying={isPlaying} />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: hp(spacing.lg),
  },
  title: {
    marginTop: hp(spacing.lg),
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    textAlign: 'center',
  },
  tone: {
    marginTop: hp(spacing.sm),
  },
  meta: {
    marginTop: hp(spacing.xs),
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.label),
    textAlign: 'center',
    ...typography.tabularNums,
  },
  error: {
    color: colors.danger,
  },
  control: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: hp(spacing.lg),
    width: CONTROL,
    height: CONTROL,
    borderRadius: radius.pill,
  },
  controlPressed: {
    opacity: 0.82,
  },
});
