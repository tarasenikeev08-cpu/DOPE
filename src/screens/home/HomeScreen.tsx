/**
 * Home — today at a glance, anchored by the score arc.
 *
 * Every figure comes from a repository read (see useHomeData.ts), funnelled
 * through `deriveHomeViewModel`.
 *
 * LAYOUT — the proportions principle:
 *  - every size is a % of the 390×844 reference, via wp()/hp();
 *  - exactly ONE `{ flex: 1 }` spacer, between the hero and the cards.
 *    The hero sits high, the cards anchor the bottom, and all slack collects
 *    in the middle — which is what stops the screen looking top-heavy.
 */
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { TrendsSection } from '../statistics/TrendsSection';
import { useFirstPaneHeight } from './useFirstPaneHeight';
import { Eyebrow } from '../../components/Eyebrow';
import { colors, spacing, typography } from '../../theme';
import { hp, wp } from '../../utils/proportions';
import { Routes } from '../../navigation/routes';
import type { MainTabNavigationProp } from '../../navigation/types';
import { emptyHomeViewModel, useHomeData } from './useHomeData';
import { FocusScoreHero } from './components/FocusScoreHero';
import { TodayCards } from './components/TodayCards';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';

export function HomeScreen() {
  const navigation = useNavigation<MainTabNavigationProp<'Home'>>();
  const state = useHomeData();
  // Rendering the empty model on the first frame keeps the layout identical to
  // the loaded state, so nothing jumps once the (local, near-instant) reads
  // land. It is also what shows if a read fails.
  const model = state.model ?? emptyHomeViewModel();

  const paneHeight = useFirstPaneHeight();
  const clearance = useTabBarClearance();

  return (
    // The tab bar owns the bottom inset, so this screen does not pad it again.
    <Screen section="home" edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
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
          <ScreenHeader
            title={model.dateLabel}
            trailing={
              <Pressable
                onPress={() => navigation.navigate(Routes.Settings)}
                accessibilityRole="button"
                accessibilityLabel="Open settings"
                // The label is ~13pt tall, so spacing.md (12) gave a ~37pt
                // target. 16 top/bottom takes it past the 44pt minimum
                // without moving the layout, which padding would.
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
            }
          />

          <FocusScoreHero focus={model.focus} />

          {/* THE single flex gap — still exactly one, still inside the pane */}
          <View style={styles.gap} />

          <View style={styles.stack}>
            <TodayCards
              model={model}
              onRoutine={() => navigation.navigate(Routes.Routine)}
              onFocusTime={() => navigation.navigate(Routes.Soundwaves)}
              onCheckIn={() => navigation.navigate(Routes.Journal)}
              onBlocking={() => navigation.navigate(Routes.BlockerSetup)}
            />
          </View>
        </View>

        {/*
          ── THE SEAM ──────────────────────────────────────────────────────
          The pane above is a peek shorter than the space over the tab bar, so
          this heading sits just inside it and is visible without scrolling.
          That IS the scroll affordance: a titled section visibly beginning. No
          chevron, no button, nothing that reads as a control.

          On a small phone or at a large type size the pane is taller than the
          screen and the seam is further down. There the card cut off by the
          fold does the same job.

          One grouped header element: a role without `accessible` leaves the
          title and the caption as separate stops.
        */}
        <View
          style={styles.seam}
          accessible
          accessibilityRole="header"
          accessibilityLabel="Trends. How the last weeks have gone."
        >
          <Text style={styles.seamTitle} maxFontSizeMultiplier={1.8}>
            Trends
          </Text>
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
  pane: {
    // Everything the proportions principle governs lives inside this.
    justifyContent: 'flex-start',
  },
  gap: {
    flex: 1,
    minHeight: hp(spacing.md),
  },
  stack: {
    paddingBottom: hp(spacing.sm),
  },
  seam: {
    marginTop: hp(spacing.md),
    marginBottom: hp(spacing.md),
    gap: hp(spacing.xs),
  },
  seamTitle: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  seamCaption: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
});
