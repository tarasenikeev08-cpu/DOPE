/**
 * The onboarding flow, as a nested stack.
 *
 * A stack rather than one screen with step state, so back navigation is the
 * platform's own — including the iOS swipe — instead of something hand-rolled.
 *
 * Each step persists its own answer on continue, so there is no shared draft
 * state to thread through: a user who quits halfway keeps what they already
 * answered, and a step revisited by going back shows what was stored.
 */
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { OnboardingParamList } from './types';
import { OnboardingRoutes } from './routes';
import { colors } from '../theme';
import { HookStep } from '../screens/onboarding/steps/HookStep';
import { ResetStep } from '../screens/onboarding/steps/ResetStep';
import { BlockerStep } from '../screens/onboarding/steps/BlockerStep';
import { RoutineStep } from '../screens/onboarding/steps/RoutineStep';
import { PaywallStep } from '../screens/onboarding/steps/PaywallStep';

const Stack = createNativeStackNavigator<OnboardingParamList>();

export function OnboardingNavigator() {
  return (
    <Stack.Navigator
      initialRouteName={OnboardingRoutes.Hook}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name={OnboardingRoutes.Hook} component={HookStep} />
      <Stack.Screen name={OnboardingRoutes.Reset} component={ResetStep} />
      <Stack.Screen name={OnboardingRoutes.Blocker} component={BlockerStep} />
      <Stack.Screen name={OnboardingRoutes.Routine} component={RoutineStep} />
      <Stack.Screen name={OnboardingRoutes.Paywall} component={PaywallStep} />
    </Stack.Navigator>
  );
}
