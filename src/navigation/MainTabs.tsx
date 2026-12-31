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
 * ICONS ABOVE LABELS, AND THE ACTIVE STATE IS NOT JUST A COLOUR
 * ══════════════════════════════════════════════════════════════════════════
 * Each tab lights in its own section's hue, and its icon goes from thin to
 * solid. The hue says which section; the weight says it is on. Same
 * solid-versus-thin idiom the routine bar uses.
 *
 * Drawn from Views rather than an icon library: four small geometric marks.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * 9px LABELS AND DYNAMIC TYPE
 * ══════════════════════════════════════════════════════════════════════════
 * In a bar 46 high, the icon, the gap and an uncapped label overflow from AX2
 * up. `maxFontSizeMultiplier` 1.6 holds the label at 14.4pt, which fits.
 * React Navigation has no option for that cap, so `tabBarLabel` renders its own
 * Text. Long-pressing a tab still shows iOS's large-content viewer.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

type IconProps = { focused: boolean; color: string };

/** A rule that is solid when focused and a hairline when it is not. */
const Rule = ({ focused, color }: IconProps) => (
  <View
    style={[
      styles.rule,
      focused ? styles.ruleFocused : null,
      { backgroundColor: color },
    ]}
  />
);

/** Home — one filled block, or an outline of it. */
const HomeIcon = ({ focused, color }: IconProps) => (
  <View style={styles.iconBox}>
    <View
      style={[
        styles.block,
        focused ? { backgroundColor: color } : styles.blockOutline,
        focused ? null : { borderColor: color },
      ]}
    />
  </View>
);

/** Routine — three stacked rules, the shape of a list of blocks. */
const RoutineIcon = ({ focused, color }: IconProps) => (
  <View style={[styles.iconBox, styles.stack]}>
    <Rule focused={focused} color={color} />
    <Rule focused={focused} color={color} />
    <Rule focused={focused} color={color} />
  </View>
);

/** Sound — an upright level meter. */
const SoundIcon = ({ focused, color }: IconProps) => (
  <View style={[styles.iconBox, styles.meter]}>
    {[styles.meterLow, styles.meterHigh, styles.meterMid].map((level, i) => (
      <View
        key={i}
        style={[
          styles.meterBar,
          level,
          focused ? styles.meterBarFocused : null,
          { backgroundColor: color },
        ]}
      />
    ))}
  </View>
);

/** Journal — a page with a written line across it. */
const JournalIcon = ({ focused, color }: IconProps) => (
  <View style={styles.iconBox}>
    <View style={[styles.page, { borderColor: color }]}>
      <View
        style={[
          styles.pageLine,
          focused ? styles.pageLineFocused : null,
          { backgroundColor: color },
        ]}
      />
    </View>
  </View>
);

/** Capped at 1.6x — see the note at the top of this file. */
const renderTabLabel =
  (title: string) =>
  ({ color }: { color: string }) =>
    (
      <Text
        style={[styles.tabLabel, { color }]}
        maxFontSizeMultiplier={1.6}
        numberOfLines={1}
      >
        {title}
      </Text>
    );

const TAB_COUNT = 4;

function tabOptions(
  title: string,
  position: number,
  icon: (props: IconProps) => React.JSX.Element,
  section: SectionName,
): BottomTabNavigationOptions {
  return {
    title,
    tabBarIcon: icon,
    tabBarLabel: renderTabLabel(title),
    tabBarAccessibilityLabel: `${title}, tab, ${position} of ${TAB_COUNT}`,
    tabBarActiveTintColor: sections[section].ink,
  };
}

/** The library's own button, with the icon and label centred in the pill. */
const TabButton = ({ style, ...rest }: BottomTabBarButtonProps) => (
  <PlatformPressable {...rest} style={[style, styles.button]} />
);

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
    <View style={styles.pill} />
  </>
);

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.cell,
        tabBarIconStyle: styles.iconBox,
        // Beside the icon is the default on a wide screen, and the cells would
        // stop being equal.
        tabBarLabelPosition: 'below-icon',
        tabBarBackground: TabBarBackground,
        tabBarButton: TabButton,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tab.Screen
        name={Routes.Home}
        component={HomeScreen}
        options={tabOptions('Home', 1, HomeIcon, 'home')}
      />
      <Tab.Screen
        name={Routes.Routine}
        component={RoutineScreen}
        options={tabOptions('Routine', 2, RoutineIcon, 'routine')}
      />
      <Tab.Screen
        name={Routes.Journal}
        component={JournalScreen}
        options={tabOptions('Journal', 3, JournalIcon, 'journal')}
      />
      <Tab.Screen
        name={Routes.Soundwaves}
        component={SoundwavesScreen}
        options={tabOptions('Sound', 4, SoundIcon, 'sound')}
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
  tabLabel: {
    marginTop: 2,
    fontSize: typography.fontSize.tab,
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tab,
  },
  iconBox: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  block: {
    width: 15,
    height: 15,
    borderRadius: radius.xs,
  },
  blockOutline: {
    borderWidth: 1.5,
  },
  stack: {
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  rule: {
    width: 16,
    height: 1,
    borderRadius: radius.pill,
    alignSelf: 'center',
  },
  ruleFocused: {
    height: 3,
  },
  meter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  meterBar: {
    width: 1,
    borderRadius: radius.pill,
  },
  meterBarFocused: {
    width: 3,
  },
  meterLow: {
    height: 8,
  },
  meterHigh: {
    height: 16,
  },
  meterMid: {
    height: 11,
  },
  page: {
    width: 14,
    height: 17,
    borderWidth: 1.5,
    borderRadius: radius.xs,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  pageLine: {
    height: 1,
    borderRadius: radius.pill,
  },
  pageLineFocused: {
    height: 3,
  },
});
