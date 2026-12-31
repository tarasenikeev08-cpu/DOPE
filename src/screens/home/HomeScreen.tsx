/**
 * Home — today at a glance, anchored by the score arc.
 *
 * Every figure comes from a repository read (see useHomeData.ts), funnelled
 * through `deriveHomeViewModel`.
 *
 * LAYOUT — the proportions principle:
 *  - every size is a % of the 390×844 reference, via wp()/hp();
 *  - one centre line: the arc, its number, its word and its note are on it, and
 *    the rows run from one margin to the other;
 *  - exactly ONE `{ flex: 1 }` spacer, between the arc and the rows. All the
 *    slack on a taller phone collects there, so the arc keeps its place under
 *    the date and the rows and the nudge keep theirs above the tab bar.
 */
import React, { useCallback, useRef } from 'react';
import { StyleSheet, View, type ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NudgeLines } from '../../components/NudgeLines';
import { TextAction } from '../../components/TextAction';
import { Screen, ScreenScroll } from '../../components/layout/Screen';
import { ScreenHeader } from '../../components/layout/ScreenHeader';
import { spacing } from '../../theme';
import { hp } from '../../utils/proportions';
import { prefersReducedMotion } from '../../utils/reduceMotion';
import { Routes } from '../../navigation/routes';
import { useTabBarClearance } from '../../navigation/tabBarMetrics';
import type { MainTabNavigationProp } from '../../navigation/types';
import { TrendsSection } from '../statistics/TrendsSection';
import { FocusScoreHero } from './components/FocusScoreHero';
import { TodayRows } from './components/TodayRows';
import { useFirstPaneHeight } from './useFirstPaneHeight';
import { emptyHomeViewModel, useHomeData } from './useHomeData';

export function HomeScreen() {
  const navigation = useNavigation<MainTabNavigationProp<'Home'>>();
  const state = useHomeData();
  // Rendering the empty model on the first frame keeps the layout identical to
  // the loaded state, so nothing jumps once the (local, near-instant) reads
  // land. It is also what shows if a read fails.
  const model = state.model ?? emptyHomeViewModel();

  const paneHeight = useFirstPaneHeight();
  const clearance = useTabBarClearance();
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** Where "This week" starts, once it has been laid out. */
  const weekTop = useRef(paneHeight);

  // The first pane fills the screen, so nothing below it shows. The system's
  // own scroll indicator is what says there is more, each time Home appears.
  useFocusEffect(
    useCallback(() => {
      scroller.current?.flashScrollIndicators();
    }, []),
  );

  return (
    // The tab bar owns the bottom inset, so this screen does not pad it again.
    <Screen section="home" edges={['top', 'left', 'right']} wide>
      <ScreenScroll
        ref={scroller}
        contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
      >
        {/*
          ── THE FIRST PANE ────────────────────────────────────────────────
          minHeight rather than height, so large Dynamic Type can push it
          taller and scroll instead of clipping. See useFirstPaneHeight.
        */}
        <View
          testID="home-today-pane"
          style={[styles.pane, { minHeight: paneHeight }]}
        >
          <ScreenHeader
            title={model.dateLabel}
            titleLabel={model.dateSpoken}
            trailing={
              <TextAction
                onPress={() => navigation.navigate(Routes.Settings)}
                accessibilityLabel="Open settings"
              >
                Settings
              </TextAction>
            }
          />

          <View style={styles.hero}>
            <FocusScoreHero
              focus={model.focus}
              onPress={() =>
                scroller.current?.scrollTo({
                  y: weekTop.current,
                  animated: !prefersReducedMotion(),
                })
              }
            />
          </View>

          {/* THE single flex gap */}
          <View style={styles.gap} />

          <TodayRows
            model={model}
            onRoutine={() => navigation.navigate(Routes.Routine)}
            onFocusTime={() => navigation.navigate(Routes.Soundwaves)}
            onCheckIn={() => navigation.navigate(Routes.Journal)}
            onBlocking={() => navigation.navigate(Routes.BlockerSetup)}
          />

          <View style={styles.nudge}>
            <NudgeLines nudge={model.nudge} />
          </View>
        </View>

        <View
          onLayout={event => {
            weekTop.current = event.nativeEvent.layout.y;
          }}
        >
          <TrendsSection />
        </View>
      </ScreenScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pane: {
    justifyContent: 'flex-start',
  },
  hero: {
    marginTop: hp(spacing.margin),
  },
  gap: {
    flex: 1,
    // The glow already keeps its own distance; this only matters on a screen
    // too short for everything.
    minHeight: hp(spacing.sm),
  },
  nudge: {
    marginTop: hp(spacing.margin),
    marginBottom: hp(spacing.lg),
  },
});
