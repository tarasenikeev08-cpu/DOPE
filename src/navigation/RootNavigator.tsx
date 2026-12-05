/**
 * Root stack navigator.
 *
 * Onboarding is the initial route in the scaffold so the flow is visible on
 * first run. Once persistence lands (build step 2), gate this on a
 * "hasOnboarded" flag instead of always starting here.
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';
import { Routes } from './routes';
import { colors, typography } from '../theme';
import { MainTabs } from './MainTabs';
import { OnboardingScreen } from '../screens/onboarding/OnboardingScreen';
import { BlockerSetupScreen } from '../screens/blocker/BlockerSetupScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <Stack.Navigator
      initialRouteName={Routes.Onboarding}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: {
          color: colors.textPrimary,
          fontWeight: typography.fontWeight.semibold,
        },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name={Routes.Onboarding}
        component={OnboardingScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name={Routes.Main}
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name={Routes.BlockerSetup}
        component={BlockerSetupScreen}
        options={{ title: 'Blocker Setup' }}
      />
      <Stack.Screen
        name={Routes.Settings}
        component={SettingsScreen}
        options={{ title: 'Settings' }}
      />
    </Stack.Navigator>
  );
}
