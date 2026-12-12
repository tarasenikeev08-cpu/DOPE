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
  Privacy: 'Privacy',
  Terms: 'Terms',
  Disclaimer: 'Disclaimer',
  DeleteData: 'DeleteData',
  ActivityLibrary: 'ActivityLibrary',
  PracticeReview: 'PracticeReview',

  // Main tabs
  Home: 'Home',
  Routine: 'Routine',
  Soundwaves: 'Soundwaves',
  Journal: 'Journal',
  Statistics: 'Statistics',
} as const;

/**
 * Steps inside the onboarding flow. Prefixed so they can never be confused
 * with the tab route of the same idea (the `Routine` tab vs this flow's
 * routine step).
 */
export const OnboardingRoutes = {
  Hook: 'OnboardingHook',
  Reset: 'OnboardingReset',
  Blocker: 'OnboardingBlocker',
  Routine: 'OnboardingRoutine',
  Paywall: 'OnboardingPaywall',
} as const;
