/**
 * Main bottom-tab navigator — the 4 core in-app destinations.
 *
 * Statistics was the fifth. It is now the lower half of Home, reached by
 * scrolling rather than by a tab: it was a secondary, read-only surface, and
 * splitting "today" from "how today compares" across two tabs made the user
 * navigate to answer one question. Nothing that was a primary action moved.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * ICONS ABOVE LABELS, AND THE ACTIVE STATE IS NOT JUST A COLOUR
 * ══════════════════════════════════════════════════════════════════════════
 * Every tab had the same 8pt dot, so the only thing separating four
 * destinations was a word in 11px. Each now has its own silhouette, and the
 * active state changes the silhouette as well as the tint: solid when
 * focused, a hairline rule or outline when not. Same solid-versus-thin idiom
 * the routine bar and the trend charts use, so one mark means one thing
 * across the app.
 *
 * Drawn from Views rather than an icon library. No library is installed and
 * adding one would mean a pod install for four small geometric marks.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * 9px LABELS AND DYNAMIC TYPE
 * ══════════════════════════════════════════════════════════════════════════
 * The spec sets labels at 9px. Measured against the ~28pt label box in a 49pt
 * bar, the icon + gap + label stack grows 21.0pt at the default size to
 * 40.1pt at AX5 — it overflows from AX2 up, and nothing was capping it.
 * `maxFontSizeMultiplier` 1.6 holds the label at 14.4pt, which fits.
 *
 * React Navigation has no option for that cap, so `tabBarLabel` renders its
 * own Text. The inactive tint is also lifted from the spec's #5F5952, which
 * measured 2.70:1 — at 9px that is well under the 4.5:1 floor.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from './types';
import { Routes } from './routes';
import { colors, typography } from '../theme';
import { HomeScreen } from '../screens/home/HomeScreen';
import { RoutineScreen } from '../screens/routine/RoutineScreen';
import { SoundwavesScreen } from '../screens/soundwaves/SoundwavesScreen';
import { JournalScreen } from '../screens/journal/JournalScreen';

const Tab = createBottomTabNavigator<MainTabParamList>();

type IconProps = { focused: boolean; color: string };

/** A bar that is solid when focused and a hairline rule when it is not. */
function Bar({
  focused,
  color,
  width,
  height,
}: IconProps & { width: number; height: number }) {
  return (
    <View
      style={[
        styles.bar,
        { width, height: focused ? height : 1, backgroundColor: color },
      ]}
    />
  );
}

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
    <Bar focused={focused} color={color} width={16} height={3} />
    <Bar focused={focused} color={color} width={16} height={3} />
    <Bar focused={focused} color={color} width={16} height={3} />
  </View>
);

/** Sound — an upright level meter. */
const SoundIcon = ({ focused, color }: IconProps) => (
  <View style={[styles.iconBox, styles.meter]}>
    {[8, 16, 11].map((h, i) => (
      <View
        key={i}
        style={[
          styles.meterBar,
          {
            height: h,
            width: focused ? 3 : 1,
            backgroundColor: color,
          },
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
          { backgroundColor: color, height: focused ? 3 : 1 },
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

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: styles.tabBar,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tab.Screen
        name={Routes.Home}
        component={HomeScreen}
        options={{
          title: 'Home',
          tabBarIcon: HomeIcon,
          tabBarLabel: renderTabLabel('Home'),
        }}
      />
      <Tab.Screen
        name={Routes.Routine}
        component={RoutineScreen}
        options={{
          title: 'Routine',
          tabBarIcon: RoutineIcon,
          tabBarLabel: renderTabLabel('Routine'),
        }}
      />
      <Tab.Screen
        name={Routes.Soundwaves}
        component={SoundwavesScreen}
        options={{
          title: 'Sound',
          tabBarIcon: SoundIcon,
          tabBarLabel: renderTabLabel('Sound'),
        }}
      />
      <Tab.Screen
        name={Routes.Journal}
        component={JournalScreen}
        options={{
          title: 'Journal',
          tabBarIcon: JournalIcon,
          tabBarLabel: renderTabLabel('Journal'),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.background,
    borderTopColor: colors.border,
  },
  tabLabel: {
    fontSize: typography.fontSize.tab,
    fontWeight: typography.fontWeight.medium,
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
    borderRadius: 3,
  },
  blockOutline: {
    borderWidth: 1.5,
  },
  stack: {
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  bar: {
    borderRadius: 1.5,
    alignSelf: 'center',
  },
  meter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  meterBar: {
    borderRadius: 1.5,
  },
  page: {
    width: 14,
    height: 17,
    borderWidth: 1.5,
    borderRadius: 2,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  pageLine: {
    borderRadius: 1,
  },
});
