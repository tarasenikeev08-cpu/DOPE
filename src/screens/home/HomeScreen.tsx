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
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/layout/Screen';
import { TrendsSection } from '../statistics/TrendsSection';
import { useFirstPaneHeight } from './useFirstPaneHeight';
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

  const paneHeight = useFirstPaneHeight();

  return (
    // The tab bar owns the bottom inset, so this screen does not pad it again.
    <Screen edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/*
          ── THE FIRST PANE ────────────────────────────────────────────────
          Today, composed exactly as it was when Home was a fixed screen: the
          proportions principle and the single flex gap apply here, in full,
          to a pane whose height is measured from the real viewport.

          minHeight rather than height, so large Dynamic Type can push it
          taller and scroll instead of clipping. See useFirstPaneHeight.
        */}
        <View
          testID="home-today-pane"
          style={[styles.pane, { minHeight: paneHeight }]}
        >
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
                <Eyebrow
                  color={pressed ? colors.textSecondary : colors.textMuted}
                >
                  Settings
                </Eyebrow>
              )}
            </Pressable>
          </View>

          <FocusScoreHero focus={model.focus} />

          {/* THE single flex gap — still exactly one, still inside the pane */}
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
        </View>

        {/*
          ── THE SEAM ──────────────────────────────────────────────────────
          The pane above is a peek shorter than the viewport, so this rule and
          its label sit just below the fold line and are visible without
          scrolling. That IS the scroll affordance: a titled section visibly
          beginning, with its caption cut off by the screen edge. No chevron,
          no button, nothing that reads as a control — a cut line says "there
          is more" more honestly than an arrow asking to be tapped.

          It is also a real section header rather than a decoration, so the
          reading order stays sensible: VoiceOver meets "Trends", then the
          caption, then the charts.
        */}
        <View
          style={styles.seam}
          // One grouped header element: a role without `accessible` leaves
          // the rule, the label and the caption as three separate stops,
          // which reads as debris rather than the start of a section.
          accessible
          accessibilityRole="header"
          accessibilityLabel="Trends. How the last weeks have gone."
        >
          <View style={styles.seamRule} />
          <Eyebrow>Trends</Eyebrow>
          <Text style={styles.seamCaption}>How the last weeks have gone.</Text>
        </View>

        <TrendsSection />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scroll: {
    // No flexGrow: the pane's own minHeight already fills the viewport, and
    // flexGrow here would stretch the content container and re-introduce a
    // second place where space is distributed.
    paddingBottom: hp(32),
  },
  pane: {
    // Everything the proportions principle governs lives inside this.
    justifyContent: 'flex-start',
  },
  seam: {
    marginTop: hp(28),
    marginBottom: hp(12),
    gap: hp(6),
  },
  seamRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginBottom: hp(10),
  },
  seamCaption: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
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
