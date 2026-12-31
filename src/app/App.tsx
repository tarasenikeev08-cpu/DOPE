/**
 * DOPE — app root.
 * DataProvider → SafeAreaProvider → NavigationContainer → RootRoutes.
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
import { RootRoutes } from './RootRoutes';
import { DataProvider } from '../data/DataProvider';
import { FocusScoreSyncProvider } from '../scoring/FocusScoreSync';
import { watchPlaybackSessions } from './watchPlaybackSessions';
import type { DataLayer } from '../data';
import { colors } from '../theme';
import { BootScreen } from './BootScreen';
import { startWatchingReduceMotion } from '../haptics';

/**
 * Begin tracking Reduce Motion at import time, not in an effect.
 *
 * Haptic feedback has to decide whether to fire SYNCHRONOUSLY, inside the
 * frame that a drag crossed a value — there is no room to await an
 * accessibility read per tick. So the flag is read once here and kept current
 * from iOS's change event. It defaults to silence until the first read lands,
 * which is the safe direction to be wrong in for a few milliseconds.
 */
startWatchingReduceMotion();

// Map our tokens onto React Navigation's theme (keeps its required `fonts`).
const navTheme: Theme = {
  ...NavDarkTheme,
  colors: {
    ...NavDarkTheme.colors,
    primary: colors.textPrimary,
    background: colors.background,
    card: colors.background,
    text: colors.textPrimary,
    border: colors.border,
    notification: colors.attentionText,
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
      {/*
        Inside DataProvider so it has a live data layer, and outside the
        navigator so the triggers survive navigation. See FocusScoreSync.tsx
        for what fires when.
      */}
      <FocusScoreSyncProvider watchExternalChanges={watchPlaybackSessions}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <StatusBar barStyle="light-content" />
          <NavigationContainer theme={navTheme}>
            <RootRoutes />
          </NavigationContainer>
        </SafeAreaProvider>
      </FocusScoreSyncProvider>
    </DataProvider>
  );
}
