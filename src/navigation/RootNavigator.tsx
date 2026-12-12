/**
 * Root stack navigator.
 *
 * `initialRouteName` is supplied by the caller, which reads the stored
 * onboarding flag first (see src/app/RootRoutes.tsx). It has to be decided
 * before the navigator mounts — changing it afterwards does not move anyone.
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';
import { Routes } from './routes';
import { colors, typography } from '../theme';
import { MainTabs } from './MainTabs';
import { OnboardingNavigator } from './OnboardingNavigator';
import { BlockerSetupScreen } from '../screens/blocker/BlockerSetupScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { PrivacyScreen } from '../screens/settings/legal/PrivacyScreen';
import { TermsScreen } from '../screens/settings/legal/TermsScreen';
import { DisclaimerScreen } from '../screens/settings/legal/DisclaimerScreen';
import { DeleteDataScreen } from '../screens/settings/DeleteDataScreen';
import { ActivityLibraryScreen } from '../screens/activities/ActivityLibraryScreen';
import { PracticeReviewScreen } from '../screens/practiceReview/PracticeReviewScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export type RootNavigatorProps = {
  /** Where the app opens: the onboarding flow, or the app itself. */
  initialRouteName: 'Onboarding' | 'Main';
};

export function RootNavigator({ initialRouteName }: RootNavigatorProps) {
  return (
    <Stack.Navigator
      initialRouteName={initialRouteName}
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
        component={OnboardingNavigator}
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
      <Stack.Screen
        name={Routes.Privacy}
        component={PrivacyScreen}
        options={{ title: 'Privacy Policy' }}
      />
      <Stack.Screen
        name={Routes.Terms}
        component={TermsScreen}
        options={{ title: 'Terms of Use' }}
      />
      <Stack.Screen
        name={Routes.Disclaimer}
        component={DisclaimerScreen}
        options={{ title: 'Disclaimer' }}
      />
      <Stack.Screen
        name={Routes.DeleteData}
        component={DeleteDataScreen}
        options={{ title: 'Delete my data' }}
      />
      <Stack.Screen
        name={Routes.ActivityLibrary}
        component={ActivityLibraryScreen}
        options={{ title: 'Practices' }}
      />
      <Stack.Screen
        name={Routes.PracticeReview}
        component={PracticeReviewScreen}
        options={{ title: 'Practice review' }}
      />
    </Stack.Navigator>
  );
}
