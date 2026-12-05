/**
 * DOPE — app root.
 * SafeAreaProvider → NavigationContainer (dark nav theme) → RootNavigator.
 */
import React from 'react';
import { StatusBar } from 'react-native';
import {
  DarkTheme as NavDarkTheme,
  NavigationContainer,
  Theme,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from '../navigation/RootNavigator';
import { colors } from '../theme';

// Map our tokens onto React Navigation's theme (keeps its required `fonts`).
const navTheme: Theme = {
  ...NavDarkTheme,
  colors: {
    ...NavDarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.surface,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.accent,
  },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <NavigationContainer theme={navTheme}>
        <RootNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
