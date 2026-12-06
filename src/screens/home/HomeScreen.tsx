/**
 * Home — today at a glance, anchored by the Focus Score.
 *
 * STATIC SHELL (build step 3): real layout and visual design, hardcoded mock
 * data. Nothing here touches the persistence layer yet — but the mocks are
 * typed with the step-2 models and funnelled through `deriveHomeViewModel`, so
 * wiring it up is a drop-in: swap the mock constants for repository reads.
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
import { deriveHomeViewModel } from './homeViewModel';
import {
  MOCK_BLOCK_ATTEMPTS,
  MOCK_FOCUS_TODAY,
  MOCK_LATEST_JOURNAL,
  MOCK_NOW_MINUTE,
  MOCK_ROUTINE_BLOCKS,
  MOCK_ROUTINE_COMPLETIONS,
  MOCK_SCORE_SERIES,
  MOCK_TODAY,
} from './homeMockData';
import { FocusScoreHero } from './components/FocusScoreHero';
import { BlockStatusCard } from './components/BlockStatusCard';
import { RoutineProgressCard } from './components/RoutineProgressCard';
import { QuickEntryTiles } from './components/QuickEntryTiles';

/**
 * The mock data is module-level and immutable, so the view model is derived
 * once at import time. It was briefly wrapped in `useMemo(..., [])`, which
 * memoised a computation over constants that can never change — i.e. it bought
 * nothing and only added a hook. Deriving it here keeps the component body down
 * to one hook.
 *
 * Step 4 replaces this constant with a repository-backed hook; the shape handed
 * to the components does not change.
 */
const MOCK_VIEW_MODEL = deriveHomeViewModel({
  today: MOCK_TODAY,
  nowMinute: MOCK_NOW_MINUTE,
  scoreSeries: MOCK_SCORE_SERIES,
  blocks: MOCK_ROUTINE_BLOCKS,
  completions: MOCK_ROUTINE_COMPLETIONS,
  attempts: MOCK_BLOCK_ATTEMPTS,
  focusToday: MOCK_FOCUS_TODAY,
  journalToday: MOCK_LATEST_JOURNAL,
});

export function HomeScreen() {
  const navigation = useNavigation<MainTabNavigationProp<'Home'>>();
  const model = MOCK_VIEW_MODEL;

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
          block={model.block}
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
