/**
 * Step 1 — the hook. One claim, stated plainly, and the privacy fact that
 * matters most to someone about to hand an app their attention data.
 */
import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { OnboardingStepLayout } from '../components/OnboardingStepLayout';
import { OnboardingRoutes } from '../../../navigation/routes';
import type { OnboardingNavigationProp } from '../../../navigation/types';

export function HookStep() {
  const navigation =
    useNavigation<OnboardingNavigationProp<'OnboardingHook'>>();

  return (
    <OnboardingStepLayout
      step={1}
      title="Take back your attention."
      subtitle="DOPE paces your day with a routine, gives you a daily check-in, and shows you how your focus is moving. Four short steps to set up."
      primaryLabel="Begin"
      onPrimary={() => navigation.navigate(OnboardingRoutes.Reset)}
      footnote="Everything stays on this device. No account, no sync."
    />
  );
}
