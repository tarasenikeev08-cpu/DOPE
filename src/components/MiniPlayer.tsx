/**
 * MiniPlayer — what is playing, above the tab bar on every tab.
 *
 * Always there. Before anything has been chosen it holds the first track in the
 * library, not playing, so the first tap on it does what it looks like it does.
 *
 * THE TIME IS HOW LONG IT HAS PLAYED, pauses left out. There is no total beside
 * it because a looping tone has none.
 *
 * Its height is fixed, because every tab keeps its content clear of it by that
 * much. So its two lines of type stop growing where they would no longer fit;
 * the Sound screen has the same words at any size.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { elapsedAt, type PlaybackSnapshot } from '../audio/playbackController';
import { describeTone, toneLabel } from '../audio/soundwaveLibrary';
import { useSoundwavePlayer } from '../audio/useSoundwavePlayer';
import { useDataLayer } from '../data/DataProvider';
import { MINI_PLAYER } from '../navigation/tabBarMetrics';
import { colors, radius, spacing, typography } from '../theme';
import { formatElapsed } from '../utils/formatDuration';
import { MIN_TOUCH_TARGET, wp } from '../utils/proportions';
import { PlayGlyph } from './PlayGlyph';
import { TrackIcon } from './TrackIcon';

/** Two lines at this scale are as tall as the bar. */
const MAX_TYPE_SCALE = 1.35;

/** Its own component, so that only it redraws every second. */
function TimerChip({ snapshot }: { snapshot: PlaybackSnapshot }) {
  const { nowMs } = useDataLayer();
  const [now, setNow] = useState(nowMs);
  const isCounting = snapshot.playingSinceMs !== null;
  useEffect(() => {
    if (!isCounting) {
      return;
    }
    setNow(nowMs());
    const timer = setInterval(() => setNow(nowMs()), 1000);
    return () => clearInterval(timer);
  }, [isCounting, nowMs]);
  const elapsed = formatElapsed(elapsedAt(snapshot, now));
  return (
    <View style={styles.chip}>
      <Text
        testID="mini-player-time"
        style={styles.time}
        maxFontSizeMultiplier={MAX_TYPE_SCALE}
        accessibilityLabel={`Played for ${elapsed}`}
      >
        {elapsed}
      </Text>
    </View>
  );
}

export function MiniPlayer() {
  const { snapshot, shown, isPlaying, ready, select } = useSoundwavePlayer();
  const { error } = snapshot;
  return (
    <View testID="mini-player" style={styles.bar}>
      <TrackIcon name={shown.icon} isPlaying={isPlaying} size={36} raised />
      <View
        style={styles.text}
        accessible
        accessibilityLabel={`${shown.title}, ${error ?? describeTone(shown)}`}
      >
        <Text
          style={styles.title}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_TYPE_SCALE}
        >
          {shown.title}
        </Text>
        <Text
          style={[styles.subtitle, error ? styles.error : null]}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_TYPE_SCALE}
        >
          {error ?? toneLabel(shown) ?? shown.description}
        </Text>
      </View>
      <TimerChip snapshot={snapshot} />
      <Pressable
        testID="mini-player-control"
        onPress={() => select(shown)}
        disabled={!ready}
        accessibilityRole="button"
        accessibilityLabel={`${isPlaying ? 'Pause' : 'Play'} ${shown.title}`}
        accessibilityState={{ disabled: !ready }}
        style={({ pressed }) => [styles.control, pressed && styles.pressed]}
      >
        <PlayGlyph isPlaying={isPlaying} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    start: MINI_PLAYER.inset,
    end: MINI_PLAYER.inset,
    bottom: MINI_PLAYER.bottom,
    height: MINI_PLAYER.height,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: wp(10),
    paddingRight: wp(spacing.xs),
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  text: {
    flex: 1,
    marginLeft: wp(spacing.tile),
    marginRight: wp(spacing.sm),
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.semibold,
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.caption),
    ...typography.tabularNums,
  },
  error: {
    color: colors.danger,
  },
  chip: {
    paddingHorizontal: wp(spacing.sm),
    paddingVertical: wp(spacing.xs),
    borderRadius: radius.pill,
    backgroundColor: colors.track,
  },
  time: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.caption),
    ...typography.tabularNums,
  },
  control: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
