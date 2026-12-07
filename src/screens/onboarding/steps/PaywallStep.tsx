/**
 * Step 5 — paywall STUB.
 *
 * No payments exist in this build (that is step 12) and pricing is still an
 * open decision, so this screen shows the plan SHAPES with no prices. Putting
 * invented numbers on a paywall — even a stub — produces a figure someone
 * screenshots and then holds you to.
 *
 * Completing this step sets the onboarding flag, which is what stops the flow
 * ever appearing again, and resets navigation to the app so back cannot return
 * into onboarding.
 */
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OnboardingStepLayout } from '../components/OnboardingStepLayout';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { useDataLayer } from '../../../data/DataProvider';
import { PLAN_PLACEHOLDERS } from '../onboardingContent';
import { Routes } from '../../../navigation/routes';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type {
  OnboardingNavigationProp,
  RootStackParamList,
} from '../../../navigation/types';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';

export function PaywallStep() {
  const navigation =
    useNavigation<OnboardingNavigationProp<'OnboardingPaywall'>>();
  const data = useDataLayer();
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    try {
      await data.settings.completeOnboarding();
    } finally {
      setBusy(false);
      // Reset the ROOT stack rather than navigate: onboarding must not sit
      // behind the app on the back stack once it is done. Typed getParent
      // because this screen's own navigator only knows the onboarding routes.
      //
      // `undefined` only happens if the flow is rendered outside the root
      // stack (a focused test). The completion flag is already written by then,
      // which is the part that matters.
      navigation
        .getParent<NativeStackNavigationProp<RootStackParamList>>()
        ?.reset({ index: 0, routes: [{ name: Routes.Main }] });
    }
  };

  return (
    <OnboardingStepLayout
      step={5}
      title="DOPE is free while it is being built."
      subtitle="Paid plans are planned, but nothing is for sale yet and nothing is charged."
      primaryLabel="Start using DOPE"
      primaryDisabled={busy}
      onPrimary={() => {
        finish();
      }}
      onBack={() => navigation.goBack()}
      footnote="No payment details are collected anywhere in this build."
    >
      <View style={styles.plans}>
        {PLAN_PLACEHOLDERS.map(plan => (
          <Card key={plan.id} style={styles.plan}>
            <View style={styles.planHead}>
              <Eyebrow>{plan.label}</Eyebrow>
              <Text style={styles.price}>Price TBD</Text>
            </View>
            <Text style={styles.note}>{plan.note}</Text>
          </Card>
        ))}
      </View>
    </OnboardingStepLayout>
  );
}

const styles = StyleSheet.create({
  plans: {
    gap: spacing.md,
  },
  plan: {
    gap: spacing.xs,
  },
  planHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  price: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  note: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(2),
  },
});
