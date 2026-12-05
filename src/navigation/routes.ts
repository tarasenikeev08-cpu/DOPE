/**
 * Route name constants — single source of truth for navigation keys.
 * Use these instead of string literals when navigating.
 */
export const Routes = {
  // Root stack
  Onboarding: 'Onboarding',
  Main: 'Main',
  BlockerSetup: 'BlockerSetup',
  Settings: 'Settings',

  // Main tabs
  Home: 'Home',
  Routine: 'Routine',
  Soundwaves: 'Soundwaves',
  Journal: 'Journal',
  Statistics: 'Statistics',
} as const;
