/**
 * Main bottom-tab navigator — the 4 core in-app destinations.
 *
 * Statistics was the fifth. It is now the lower half of Home, reached by
 * scrolling rather than by a tab: it was a secondary, read-only surface, and
 * splitting "today" from "how today compares" across two tabs made the user
 * navigate to answer one question. Nothing that was a primary action moved.
 *
 * Tab icons are intentionally a minimal abstract dot (no icon library yet —
 * that's a later decision). Styling pulls from theme tokens only.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from './types';
import { Routes } from './routes';
import { colors, typography } from '../theme';
import { HomeScreen } from '../screens/home/HomeScreen';
import { RoutineScreen } from '../screens/routine/RoutineScreen';
import { SoundwavesScreen } from '../screens/soundwaves/SoundwavesScreen';
import { JournalScreen } from '../screens/journal/JournalScreen';

const Tab = createBottomTabNavigator<MainTabParamList>();

// Defined at module scope (not during render) to satisfy the no-unstable-
// nested-components rule. Receives the tab's active/inactive tint as `color`.
const renderTabIcon = ({ color }: { color: string }) => (
  <View style={[styles.dot, { backgroundColor: color }]} />
);

export function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarIcon: renderTabIcon,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tab.Screen
        name={Routes.Home}
        component={HomeScreen}
        options={{ title: 'Home' }}
      />
      <Tab.Screen
        name={Routes.Routine}
        component={RoutineScreen}
        options={{ title: 'Routine' }}
      />
      <Tab.Screen
        name={Routes.Soundwaves}
        component={SoundwavesScreen}
        options={{ title: 'Sound' }}
      />
      <Tab.Screen
        name={Routes.Journal}
        component={JournalScreen}
        options={{ title: 'Journal' }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
  },
  tabLabel: {
    fontSize: typography.fontSize.micro,
    fontWeight: typography.fontWeight.medium,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
