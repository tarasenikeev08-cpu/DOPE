import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Placeholder } from '../../components/Placeholder';
import { Routes } from '../../navigation/routes';

export function OnboardingScreen() {
  const navigation = useNavigation();
  return (
    <Placeholder
      eyebrow="Welcome"
      title="Take back your attention"
      description="Hook → what you're resetting from → pick apps to block → routine basics → paywall. Low-burden, tap-first. (Flow built in step 8.)"
      actions={[
        {
          label: 'Enter app',
          onPress: () => navigation.navigate(Routes.Main),
          variant: 'primary',
        },
      ]}
    />
  );
}
