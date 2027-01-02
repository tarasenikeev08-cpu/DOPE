/**
 * Sound — the library. WIRED to the real persistence layer.
 *
 * The screen is thin on purpose. It lists the manifest
 * (src/audio/soundwaveLibrary.ts) and tells the playback controller what was
 * tapped; it owns neither the audio engine nor the listening-time logging, so
 * real tracks drop in by editing the manifest and nothing here changes. What is
 * playing is in the mini-player, which is above the tab bar on every tab.
 *
 * LAYOUT: sizes as % of 390x844 via wp()/hp(). The whole page scrolls as one,
 * because the track list will grow.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, ScreenScroll } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { Eyebrow } from '../../components/Eyebrow';
import { colors, spacing, typography } from '../../theme';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';
import { hp, wp } from '../../utils/proportions';
import { SOUNDWAVE_GROUPS, tracksInGroup } from '../../audio/soundwaveLibrary';
import { useSoundwavePlayer } from '../../audio/useSoundwavePlayer';
import { TrackRow } from './components/TrackRow';

export function SoundwavesScreen() {
  const { loaded, isPlaying, ready, select } = useSoundwavePlayer({
    prepareOnMount: true,
  });
  const clearance = useTabBarClearance();

  return (
    <Screen section="sound" edges={['top', 'left', 'right']}>
      <ScreenScroll
        contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Sound" />

        {SOUNDWAVE_GROUPS.map(group => (
          <View key={group.id} style={styles.group}>
            <Eyebrow asHeading>{group.label}</Eyebrow>
            <View style={styles.rows}>
              {tracksInGroup(group.id).map(track => (
                <TrackRow
                  key={track.id}
                  track={track}
                  isActive={loaded?.id === track.id}
                  isPlaying={isPlaying && loaded?.id === track.id}
                  disabled={!ready}
                  onPress={() => select(track)}
                />
              ))}
            </View>
          </View>
        ))}

        <Text style={styles.notice}>
          Sound keeps playing when you lock the screen.
        </Text>
      </ScreenScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: {
    marginTop: hp(spacing.lg),
  },
  rows: {
    marginTop: hp(spacing.sm),
  },
  notice: {
    marginTop: hp(spacing.lg),
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.caption),
    lineHeight: wp(typography.fontSize.caption) * typography.lineHeight.normal,
  },
});
