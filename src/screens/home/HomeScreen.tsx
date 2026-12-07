/**
 * Home — today at a glance, anchored by the Focus Score.
 *
 * WIRED to the real persistence layer. The mock data this screen shipped with
 * in step 3 is gone; every figure now comes from a repository read (see
 * useHomeData.ts), funnelled through the same `deriveHomeViewModel` the shell
 * used — which is what made the swap a drop-in.
 *
 * LAYOUT — the Ember proportions principle:
 *  - every size is a % of the 390×844 reference, via wp()/hp();
 *  - exactly ONE `{ flex: 1 }` spacer, between the hero and the lower stack.
 *    The hero sits high, the cards anchor the bottom, and all slack collects
 *    in the middle — which is what stops the screen looking top-heavy.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/layout/Screen';
import { Eyebrow } from '../../components/Eyebrow';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { Routes } from '../../navigation/routes';
import type { MainTabNavigationProp } from '../../navigation/types';
import { emptyHomeViewModel, useHomeData } from './useHomeData';
import { FocusScoreHero } from './components/FocusScoreHero';
import { BlockStatusCard } from './components/BlockStatusCard';
import { RoutineProgressCard } from './components/RoutineProgressCard';
import { QuickEntryTiles } from './components/QuickEntryTiles';

export function HomeScreen() {
  const navigation = useNavigation<MainTabNavigationProp<'Home'>>();
  const state = useHomeData();
  // Rendering the empty model on the first frame keeps the layout identical to
  // the loaded state, so nothing jumps once the (local, near-instant) reads
  // land. It is also what shows if a read fails.
  const model = state.model ?? emptyHomeViewModel();

  return (
    // The tab bar owns the bottom inset, so this screen does not pad it again.
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.date}>{model.dateLabel}</Text>
        <Pressable
          onPress={() => navigation.navigate(Routes.Settings)}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          // The label is ~13pt tall, so spacing.md (12) gave a ~37pt target.
          // 16 top/bottom takes it past the 44pt minimum without moving the
          // layout, which padding would.
          hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }}
        >
          {({ pressed }) => (
            <Eyebrow color={pressed ? colors.textSecondary : colors.textMuted}>
              Settings
            </Eyebrow>
          )}
        </Pressable>
      </View>

      <FocusScoreHero focus={model.focus} />

      {/* THE single flex gap */}
      <View style={styles.gap} />

      <View style={styles.stack}>
        <BlockStatusCard
          blocker={model.blocker}
          onPress={() => navigation.navigate(Routes.BlockerSetup)}
        />
        <RoutineProgressCard
          routine={model.routine}
          onPress={() => navigation.navigate(Routes.Routine)}
        />
        <QuickEntryTiles
          quick={model.quick}
          onJournalPress={() => navigation.navigate(Routes.Journal)}
          onSoundwavesPress={() => navigation.navigate(Routes.Soundwaves)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // minHeight, not height: the date must be able to grow with Dynamic Type
    // instead of being clipped to a fixed box.
    minHeight: hp(40),
  },
  date: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
  },
  gap: {
    flex: 1,
    minHeight: hp(16),
  },
  stack: {
    gap: spacing.md,
    paddingBottom: hp(10),
  },
});
