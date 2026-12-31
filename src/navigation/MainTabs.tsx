/**
 * Main bottom-tab navigator — the four in-app destinations.
 *
 * Statistics is not one of them: it is the lower half of Home, reached by
 * scrolling. "Today" and "how today compares" are one question.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * A FLOATING PILL, BUILT FROM THE STOCK BAR
 * ══════════════════════════════════════════════════════════════════════════
 * Everything that floats it is style. The library's own bar still does the
 * roles, the large-content viewer and the press handling. It only announces
 * "Home, tab, 1 of 4" when the label is a plain string, and these are not (see
 * the end of this note), so `tabOptions` says it instead.
 *
 * Content scrolls underneath, so every tab adds `useTabBarClearance()` to its
 * bottom padding. The scrim behind the pill fades that content to black before
 * it reaches the bar: without it, a half-covered line of text sits in the gap
 * under the pill.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * A DOT ABOVE EACH LABEL, AND THE ACTIVE STATE IS NOT JUST A COLOUR
 * ══════════════════════════════════════════════════════════════════════════
 * The active tab's dot lights in its section's hue and a tinted pill sits behind
 * the cell. The pill is there or it is not, which needs no colour vision.
 *
 * Four equal cells, and everything in a cell is centred on it. The active pill
 * is inset by the same amount on every side, so its corners are concentric with
 * the bar's.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * 10px LABELS AND DYNAMIC TYPE
 * ══════════════════════════════════════════════════════════════════════════
 * A label may grow until the longest one, ROUTINE, fills its pill, and no
 * further: in four fixed cells the alternative is cutting a word off.
 * Long-pressing a tab still shows iOS's large-content viewer.
 *
 * React Navigation has no option for that cap, so `tabBarLabel` renders its own
 * Text.
 */
import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  createBottomTabNavigator,
  type BottomTabBarButtonProps,
  type BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import { PlatformPressable } from '@react-navigation/elements';
import type { MainTabParamList } from './types';
import { Routes } from './routes';
import {
  colors,
  radius,
  sections,
  typography,
  type SectionName,
} from '../theme';
import { TAB_BAR } from './tabBarMetrics';
import { HomeScreen } from '../screens/home/HomeScreen';
import { RoutineScreen } from '../screens/routine/RoutineScreen';
import { SoundwavesScreen } from '../screens/soundwaves/SoundwavesScreen';
import { JournalScreen } from '../screens/journal/JournalScreen';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_COUNT = 4;

/** A dot: the section's hue when active, a quiet grey when not. */
const Dot = ({ focused, color }: { focused: boolean; color: string }) => (
  <View
    style={[
      styles.dot,
      { backgroundColor: focused ? color : colors.progressTrack },
    ]}
  />
);

/** ROUTINE and JOURNAL at 1x, tracking included, rounded up. */
const LONGEST_LABEL = 56;

/** How far a label can grow before it no longer fits the active pill. */
export function tabLabelMaxScale(windowWidth: number): number {
  const cell = (windowWidth - 2 * TAB_BAR.inset) / TAB_COUNT;
  const room = cell - 2 * TAB_BAR.activeInset - TAB_BAR.activePadding * 2;
  return Math.min(1.6, Math.max(1, room / LONGEST_LABEL));
}

function TabLabel({ title, focused }: { title: string; focused: boolean }) {
  const { width } = useWindowDimensions();
  return (
    <Text
      style={[styles.tabLabel, focused && styles.tabLabelFocused]}
      maxFontSizeMultiplier={tabLabelMaxScale(width)}
      numberOfLines={1}
    >
      {title}
    </Text>
  );
}

const renderTabLabel =
  (title: string) =>
  ({ focused }: { focused: boolean }) =>
    <TabLabel title={title} focused={focused} />;

/**
 * The library's own button, with the dot and label centred in the cell and, on
 * the active tab, the pill behind them.
 */
const renderTabButton =
  (section: SectionName) =>
  ({ style, children, ...rest }: BottomTabBarButtonProps) =>
    (
      <PlatformPressable {...rest} style={[style, styles.button]}>
        {rest['aria-selected'] ? (
          <View
            testID="active-tab"
            style={[
              styles.activePill,
              { backgroundColor: sections[section].tint },
            ]}
          />
        ) : null}
        {children}
      </PlatformPressable>
    );

function tabOptions(
  title: string,
  position: number,
  section: SectionName,
): BottomTabNavigationOptions {
  return {
    title,
    tabBarIcon: Dot,
    tabBarLabel: renderTabLabel(title),
    tabBarAccessibilityLabel: `${title}, tab, ${position} of ${TAB_COUNT}`,
    tabBarActiveTintColor: sections[section].ink,
    tabBarButton: renderTabButton(section),
    tabBarButtonTestID: 'tab-cell',
  };
}

/** The pill, and the fade behind it. */
const TabBarBackground = () => (
  <>
    <View style={styles.scrim}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="tabScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.background} stopOpacity="0" />
            <Stop
              offset="0.25"
              stopColor={colors.background}
              stopOpacity="0.95"
            />
            <Stop offset="1" stopColor={colors.background} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#tabScrim)" />
      </Svg>
    </View>
    <View testID="tab-pill" style={styles.pill} />
  </>
);

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.cell,
        tabBarIconStyle: styles.dotBox,
        // Beside the icon is the default on a wide screen, and the cells would
        // stop being equal.
        tabBarLabelPosition: 'below-icon',
        tabBarBackground: TabBarBackground,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tab.Screen
        name={Routes.Home}
        component={HomeScreen}
        options={tabOptions('Home', 1, 'home')}
      />
      <Tab.Screen
        name={Routes.Routine}
        component={RoutineScreen}
        options={tabOptions('Routine', 2, 'routine')}
      />
      <Tab.Screen
        name={Routes.Journal}
        component={JournalScreen}
        options={tabOptions('Journal', 3, 'journal')}
      />
      <Tab.Screen
        name={Routes.Soundwaves}
        component={SoundwavesScreen}
        options={tabOptions('Sound', 4, 'sound')}
      />
    </Tab.Navigator>
  );
}

/**
 * How far above the pill the fade begins. No more than the gap a pinned card
 * leaves above the bar, or the fade eats the card's bottom edge.
 */
const SCRIM_RISE = 8;

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    // `start`/`end`, because the library sets those and they beat left/right.
    start: TAB_BAR.inset,
    end: TAB_BAR.inset,
    bottom: TAB_BAR.lift,
    height: TAB_BAR.height,
    paddingBottom: 0,
    paddingHorizontal: 0,
    borderTopWidth: 0,
    elevation: 0,
  },
  scrim: {
    position: 'absolute',
    left: -TAB_BAR.inset,
    right: -TAB_BAR.inset,
    top: -SCRIM_RISE,
    bottom: -TAB_BAR.lift,
  },
  pill: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.pill,
    backgroundColor: colors.tabBar,
  },
  cell: {
    flex: 1,
    height: TAB_BAR.height,
  },
  button: {
    justifyContent: 'center',
    padding: 0,
  },
  activePill: {
    position: 'absolute',
    top: TAB_BAR.activeInset,
    bottom: TAB_BAR.activeInset,
    left: TAB_BAR.activeInset,
    right: TAB_BAR.activeInset,
    borderRadius: radius.pill,
  },
  tabLabel: {
    marginTop: 5,
    color: colors.tabInactive,
    fontSize: typography.fontSize.tab,
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tab,
    // Tracking adds a gap after the last letter; this keeps the word centred
    // under its dot.
    marginRight: -typography.letterSpacing.tab,
    textTransform: 'uppercase',
  },
  tabLabelFocused: {
    color: colors.textPrimary,
  },
  dotBox: {
    width: 8,
    height: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
});
