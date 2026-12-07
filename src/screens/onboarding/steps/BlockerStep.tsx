/**
 * Step 3 — blocking, captured as INTENT.
 *
 * This step deliberately does not imitate Apple's app picker. The real one
 * needs an entitlement Apple grants by review, runs only on a device, and
 * hands back opaque tokens the app can never read — so a convincing list of
 * the user's apps would misrepresent both what works today and what DOPE can
 * ever see. See src/blocker/blockerIntent.ts for the seam step 11 fills.
 *
 * It asks instead at the level Apple does expose — content categories — and
 * says plainly that blocking is switched on later.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OnboardingStepLayout } from '../components/OnboardingStepLayout';
import { ChoiceChips } from '../components/ChoiceChips';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { useDataLayer } from '../../../data/DataProvider';
import {
  BLOCKER_CATEGORIES,
  getBlockerPicker,
  isBlockerCategoryId,
} from '../../../blocker/blockerIntent';
import { OnboardingRoutes } from '../../../navigation/routes';
import type { OnboardingNavigationProp } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../theme';
import { wp } from '../../../utils/proportions';

const CHIP_OPTIONS = BLOCKER_CATEGORIES.map(category => ({
  id: category.id,
  label: category.label,
}));

export function BlockerStep() {
  const navigation =
    useNavigation<OnboardingNavigationProp<'OnboardingBlocker'>>();
  const data = useDataLayer();
  const picker = getBlockerPicker();
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    data.settings
      .get('blockerIntent')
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

  const goNext = () => navigation.navigate(OnboardingRoutes.Routine);

  const saveAndContinue = async () => {
    setBusy(true);
    try {
      // Goes through the picker seam even now: the placeholder passes the
      // intent straight back, and step 11's native picker will return a real
      // selection from this same call.
      const result = await picker.present({
        categories: selected.filter(isBlockerCategoryId),
        hasSystemSelection: false,
      });
      await data.settings.set('blockerIntent', result.categories);
    } finally {
      setBusy(false);
      goNext();
    }
  };

  return (
    <OnboardingStepLayout
      step={3}
      title="What should be blocked?"
      subtitle="Tell DOPE the kinds of app to lock down. You will choose the exact ones on your device."
      primaryLabel="Continue"
      primaryDisabled={busy}
      onPrimary={() => {
        saveAndContinue();
      }}
      onSkip={goNext}
      onBack={() => navigation.goBack()}
    >
      <View style={styles.content}>
        <ChoiceChips
          options={CHIP_OPTIONS}
          selected={selected}
          onToggle={toggle}
          disabled={busy}
        />

        <Card style={styles.notice}>
          <Eyebrow>Set up later</Eyebrow>
          <Text style={styles.noticeText}>
            Blocking runs through Apple&rsquo;s Screen Time, which needs
            permission on the device itself. That step is not in this build yet,
            so nothing is blocked for now — what you pick here is saved as your
            starting point.
          </Text>
          <Text style={styles.noticeText}>
            When you do pick apps, Apple does not tell DOPE which ones. The app
            can switch your choices on and off without ever seeing them.
          </Text>
        </Card>
      </View>
    </OnboardingStepLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
  },
  notice: {
    gap: spacing.sm,
  },
  noticeText: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
});
