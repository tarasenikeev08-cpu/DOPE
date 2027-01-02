/**
 * Home — today at a glance, anchored by the score arc.
 *
 * Every figure comes from a repository read (see useHomeData.ts), funnelled
 * through `deriveHomeViewModel`.
 *
 * LAYOUT — the proportions principle:
 *  - every size is a % of the 390×844 reference, via wp()/hp();
 *  - the arc is 61% of the width, and the header, the arc and the space around
 *    it come to about 43% of the first viewport;
 *  - fixed gaps between sections, so nothing stretches on a taller phone and
 *    what is below simply comes up sooner.
 *
 * This week is the lower half, and is only there once there is a week to show.
 */
import React, { useRef } from 'react';
import { StyleSheet, View, type ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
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
import { TodayTiles } from './components/TodayTiles';
import { emptyHomeViewModel, useHomeData } from './useHomeData';

export function HomeScreen() {
  const navigation = useNavigation<MainTabNavigationProp<'Home'>>();
  const state = useHomeData();
  // Rendering the empty model on the first frame keeps the layout identical to
  // the loaded state, so nothing jumps once the (local, near-instant) reads
  // land. It is also what shows if a read fails.
  const model = state.model ?? emptyHomeViewModel();

  const clearance = useTabBarClearance();
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);
  /** Where "This week" starts, once it has been laid out. */
  const weekTop = useRef(0);

  return (
    // The tab bar owns the bottom inset, so this screen does not pad it again.
    <Screen section="home" edges={['top', 'left', 'right']}>
      <ScreenScroll
        ref={scroller}
        contentContainerStyle={{ paddingBottom: clearance + hp(spacing.lg) }}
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
            onPress={
              model.hasTrends
                ? () =>
                    scroller.current?.scrollTo({
                      y: weekTop.current,
                      animated: !prefersReducedMotion(),
                    })
                : undefined
            }
          />
        </View>

        <TodayTiles
          model={model}
          onRoutine={() => navigation.navigate(Routes.Routine)}
          onFocusTime={() => navigation.navigate(Routes.Soundwaves)}
          onCheckIn={() => navigation.navigate(Routes.Journal)}
          onBlocking={() => navigation.navigate(Routes.BlockerSetup)}
        />

        <View style={styles.nudge}>
          <NudgeLines nudge={model.nudge} />
        </View>

        {model.hasTrends ? (
          <View
            style={styles.week}
            onLayout={event => {
              weekTop.current = event.nativeEvent.layout.y;
            }}
          >
            <TrendsSection />
          </View>
        ) : null}
      </ScreenScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginTop: hp(spacing.lg),
    marginBottom: hp(spacing.xl),
  },
  nudge: {
    marginTop: hp(spacing.lg),
  },
  week: {
    marginTop: hp(spacing.xl),
  },
});
