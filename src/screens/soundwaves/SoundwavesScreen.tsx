/**
 * Focus soundwaves — library and player. WIRED to the real persistence layer.
 *
 * The screen itself is thin on purpose. It renders the manifest
 * (src/audio/soundwaveLibrary.ts) and drives the playback controller; it owns
 * neither the audio engine nor the listening-time logging, so real tracks drop
 * in by editing the manifest and nothing here changes.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(), with ONE flex region between the
 * pinned header and the pinned transport. As on the Routine screen that region
 * holds the library and scrolls, because the track list will grow.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { Card } from '../../components/Card';
import { Eyebrow } from '../../components/Eyebrow';
import { colors, spacing, typography } from '../../theme';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';
import { hp, wp } from '../../utils/proportions';
import {
  findTrack,
  SOUNDWAVE_GROUPS,
  tracksInGroup,
  type SoundwaveTrack,
} from '../../audio/soundwaveLibrary';
import { NowPlayingBar } from './components/NowPlayingBar';
import { TrackRow } from './components/TrackRow';
import { useSoundwavePlayer } from './useSoundwavePlayer';

export function SoundwavesScreen() {
  const { snapshot, controller, ready } = useSoundwavePlayer();
  const clearance = useTabBarClearance();

  const activeTrack: SoundwaveTrack | null =
    snapshot.trackId === null ? null : findTrack(snapshot.trackId);
  const isPlaying = snapshot.status === 'playing';

  const selectTrack = (track: SoundwaveTrack) => {
    if (!controller) {
      return;
    }
    // Tapping the track that is already playing pauses it, so the row works
    // as a transport too and the pinned button is never the only way to stop.
    if (snapshot.trackId === track.id) {
      controller.toggle();
      return;
    }
    controller.playTrack(track);
  };

  return (
    <Screen section="sound" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Soundwaves" subtitle="Plays in the background" />

      {/* THE single flex region */}
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <Card style={styles.notice}>
            <Eyebrow>Placeholder library</Eyebrow>
            <Text style={styles.noticeText}>
              These are synthesised stand-in tones so the player works end to
              end. The frequencies are the stand-ins&rsquo; own. The real tracks
              are still to be chosen.
            </Text>
          </Card>

          {SOUNDWAVE_GROUPS.map(group => {
            const tracks = tracksInGroup(group.id);
            if (tracks.length === 0) {
              return null;
            }
            return (
              <View key={group.id} style={styles.group}>
                <View style={styles.groupHead}>
                  <Eyebrow>{group.label}</Eyebrow>
                  <Text style={styles.groupHint}>{group.description}</Text>
                </View>
                {tracks.map(track => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    isActive={snapshot.trackId === track.id}
                    isPlaying={isPlaying && snapshot.trackId === track.id}
                    disabled={!ready}
                    onPress={() => selectTrack(track)}
                  />
                ))}
              </View>
            );
          })}
        </ScrollView>
      </View>

      <View style={{ paddingBottom: clearance + spacing.sm }}>
        <NowPlayingBar
          track={activeTrack}
          status={snapshot.status}
          error={snapshot.error}
          disabled={!ready}
          onToggle={() => {
            controller?.toggle();
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    minHeight: hp(spacing.md),
  },
  scroll: {
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.lg,
  },
  notice: {
    gap: spacing.xs,
  },
  noticeText: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  group: {
    gap: spacing.sm,
  },
  groupHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupHint: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
});
