/**
 * Step 2 — what the user is resetting from.
 *
 * Multi-select, skippable, and saved to settings on continue so a user who
 * quits halfway does not have to answer twice.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { OnboardingStepLayout } from '../components/OnboardingStepLayout';
import { ChoiceChips } from '../components/ChoiceChips';
import { DISTRACTION_OPTIONS } from '../onboardingContent';
import { useDataLayer } from '../../../data/DataProvider';
import { OnboardingRoutes } from '../../../navigation/routes';
import type { OnboardingNavigationProp } from '../../../navigation/types';

export function ResetStep() {
  const navigation =
    useNavigation<OnboardingNavigationProp<'OnboardingReset'>>();
  const data = useDataLayer();
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    data.settings
      .get('resetFocusAreas')
      .then(stored => {
        if (!cancelled) {
          setSelected(stored);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data]);

  const toggle = useCallback((id: string) => {
    setSelected(current =>
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id],
    );
  }, []);

  const goNext = () => navigation.navigate(OnboardingRoutes.Blocker);

  const saveAndContinue = async () => {
    setBusy(true);
    try {
      await data.settings.set('resetFocusAreas', selected);
    } finally {
      setBusy(false);
      goNext();
    }
  };

  return (
    <OnboardingStepLayout
      step={2}
      title="What is pulling at you?"
      subtitle="Pick whatever applies. It shapes what DOPE suggests, and you can change it later."
      primaryLabel="Continue"
      primaryDisabled={busy}
      onPrimary={() => {
        saveAndContinue();
      }}
      onSkip={goNext}
      onBack={() => navigation.goBack()}
    >
      <ChoiceChips
        options={DISTRACTION_OPTIONS}
        selected={selected}
        onToggle={toggle}
        disabled={busy}
      />
    </OnboardingStepLayout>
  );
}
