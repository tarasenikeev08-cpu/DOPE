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
import type {
  CompositeNavigationProp,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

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

/**
 * Navigation prop for a screen inside the bottom tabs that also needs to reach
 * root-stack routes (Home pushes BlockerSetup and Settings while switching
 * tabs to Journal and Soundwaves). Composite, so both are type-checked.
 */
export type MainTabNavigationProp<T extends keyof MainTabParamList> =
  CompositeNavigationProp<
    BottomTabNavigationProp<MainTabParamList, T>,
    NativeStackNavigationProp<RootStackParamList>
  >;
