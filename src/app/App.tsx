/**
 * DOPE — app root.
 * DataProvider → SafeAreaProvider → NavigationContainer → RootNavigator.
 *
 * The database is opened once, here, before any screen renders, so screens can
 * use `useDataLayer()` synchronously instead of each handling a null layer.
 */
import React from 'react';
import { StatusBar } from 'react-native';
import {
  DarkTheme as NavDarkTheme,
  NavigationContainer,
  Theme,
} from '@react-navigation/native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { RootNavigator } from '../navigation/RootNavigator';
import { DataProvider } from '../data/DataProvider';
import type { DataLayer } from '../data';
import { colors } from '../theme';
import { BootScreen } from './BootScreen';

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

export type AppProps = {
  /**
   * Test seam only. Omitted in production, where DataProvider opens the real
   * SQLite database; tests pass a node:sqlite-backed layer so the whole app can
   * be rendered without native code.
   */
  dataLayer?: DataLayer;
};

export default function App({ dataLayer }: AppProps = {}) {
  return (
    <DataProvider
      dataLayer={dataLayer}
      renderLoading={() => <BootScreen />}
      renderError={error => <BootScreen error={error} />}
    >
      {/*
        initialMetrics lets SafeAreaProvider render on the first pass instead of
        waiting for a layout event, which avoids a blank frame at launch.
      */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar barStyle="light-content" />
        <NavigationContainer theme={navTheme}>
          <RootNavigator />
        </NavigationContainer>
      </SafeAreaProvider>
    </DataProvider>
  );
}
