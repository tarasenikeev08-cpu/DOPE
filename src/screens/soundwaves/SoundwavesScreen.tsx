/**
 * Focus soundwaves — player and library. WIRED to the real persistence layer.
 *
 * The screen itself is thin on purpose. It renders the manifest
 * (src/audio/soundwaveLibrary.ts) and drives the playback controller; it owns
 * neither the audio engine nor the listening-time logging, so real tracks drop
 * in by editing the manifest and nothing here changes.
 *
 * The player is always there. Before anything has been chosen it holds the
 * first track in the library, not playing, so the first tap on it does what it
 * looks like it does.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(). The card and the list share both
 * margins, and the whole page scrolls as one, because the track list will grow.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, ScreenScroll } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { useDataLayer } from '../../data/DataProvider';
import { colors, spacing, typography } from '../../theme';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';
import { hp, wp } from '../../utils/proportions';
import {
  findTrack,
  SOUNDWAVE_LIBRARY,
  type SoundwaveTrack,
} from '../../audio/soundwaveLibrary';
import { PlayerCard } from './components/PlayerCard';
import { TrackRow } from './components/TrackRow';
import { useSoundwavePlayer } from './useSoundwavePlayer';

export function SoundwavesScreen() {
  const data = useDataLayer();
  const { snapshot, controller, ready } = useSoundwavePlayer();
  const clearance = useTabBarClearance();

  const loaded: SoundwaveTrack | null =
    snapshot.trackId === null ? null : findTrack(snapshot.trackId);
  const isPlaying = snapshot.status === 'playing';
  const hasPlaceholders = SOUNDWAVE_LIBRARY.some(track => track.isPlaceholder);

  /** Plays it, or pauses and resumes it if it is the one already loaded. */
  const selectTrack = (track: SoundwaveTrack) => {
    if (loaded?.id === track.id) {
      controller?.toggle();
      return;
    }
    controller?.playTrack(track);
  };

  const shown = loaded ?? SOUNDWAVE_LIBRARY[0];

  return (
    <Screen section="sound" edges={['top', 'left', 'right']} wide>
      <ScreenScroll
        contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Sound" />

        <View style={styles.player}>
          <PlayerCard
            track={shown}
            snapshot={snapshot}
            nowMs={data.nowMs}
            disabled={!ready}
            onToggle={() => selectTrack(shown)}
          />
        </View>

        <View style={styles.library}>
          <ScreenHeader
            title="Library"
            subtitle={hasPlaceholders ? 'Placeholder tones' : undefined}
          />
          {SOUNDWAVE_LIBRARY.map((track, index) => (
            <TrackRow
              key={track.id}
              track={track}
              isFirst={index === 0}
              isActive={loaded?.id === track.id}
              isPlaying={isPlaying && loaded?.id === track.id}
              disabled={!ready}
              onPress={() => selectTrack(track)}
            />
          ))}
        </View>

        <Text style={styles.notice}>
          Sound keeps playing when you lock the screen.
          {hasPlaceholders
            ? ' These are synthesised stand-in tones, and the frequencies are the stand-ins’ own. The real tracks are still to be chosen.'
            : ''}
        </Text>
      </ScreenScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  player: {
    marginTop: hp(spacing.sm),
  },
  library: {
    marginTop: hp(spacing.md),
  },
  notice: {
    marginTop: hp(spacing.md),
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.caption),
    lineHeight: wp(typography.fontSize.caption) * typography.lineHeight.normal,
  },
});
