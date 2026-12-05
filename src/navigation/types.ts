/**
 * Navigation type definitions.
 *
 * Structure:
 *   RootStack
 *     ├─ Onboarding      (full-screen flow — initial route in the scaffold)
 *     ├─ Main            (bottom tabs: Home / Routine / Soundwaves / Journal / Statistics)
 *     ├─ BlockerSetup    (pushed — native Screen Time module lands here later)
 *     └─ Settings        (pushed — legal, delete data, manage blocks/routine)
 *
 * (Widget is a native home-screen extension, not an in-app route — build step 10.)
 */
import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Home: undefined;
  Routine: undefined;
  Soundwaves: undefined;
  Journal: undefined;
  Statistics: undefined;
};

export type RootStackParamList = {
  Onboarding: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  BlockerSetup: undefined;
  Settings: undefined;
};

// Make useNavigation()/<Link> etc. type-aware app-wide.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
