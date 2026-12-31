/**
 * Step 4 — a first routine.
 *
 * Three blocks, pre-selected. A new user accepting a sensible default beats a
 * new user designing a schedule, and the routine screen exists for tuning it.
 * Fully skippable.
 */
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OnboardingStepLayout } from '../components/OnboardingStepLayout';
import { Card } from '../../../components/Card';
import { CheckMark } from '../../../components/CheckMark';
import { useDataLayer } from '../../../data/DataProvider';
import { STARTER_BLOCKS } from '../onboardingContent';
import { applyStarterRoutine } from '../applyStarterRoutine';
import { OnboardingRoutes } from '../../../navigation/routes';
import type { OnboardingNavigationProp } from '../../../navigation/types';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { formatTimeWindow } from '../../../utils/formatTime';
import { useStepSave } from '../useStepSave';

export function RoutineStep() {
  const navigation =
    useNavigation<OnboardingNavigationProp<'OnboardingRoutine'>>();
  const data = useDataLayer();
  // Pre-selected: the low-burden default is accepting all three.
  const [selected, setSelected] = useState<string[]>(
    STARTER_BLOCKS.map(block => block.id),
  );
  const [alreadyHave, setAlreadyHave] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    data.routine
      .listBlocks({ includeDisabled: true })
      .then(blocks => {
        if (cancelled) {
          return;
        }
        const labels = new Set(blocks.map(block => block.label));
        setAlreadyHave(
          STARTER_BLOCKS.filter(block => labels.has(block.input.label)).map(
            block => block.id,
          ),
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [data]);

  const toggle = (id: string) => {
    setSelected(current =>
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id],
    );
  };

  const goNext = () => navigation.navigate(OnboardingRoutes.Paywall);

  const { busy, error, saveAndContinue } = useStepSave(
    () => applyStarterRoutine(data, selected),
    goNext,
  );

  return (
    <OnboardingStepLayout
      step={4}
      title="Shape your day."
      subtitle="A starting routine. Keep what fits, drop what does not — you can edit all of it later."
      primaryLabel={
        selected.length === 0
          ? 'Continue without a routine'
          : 'Use this routine'
      }
      primaryDisabled={busy}
      onPrimary={() => {
        saveAndContinue();
      }}
      error={error}
      onSkip={goNext}
      onBack={() => navigation.goBack()}
    >
      <View style={styles.list}>
        {STARTER_BLOCKS.map(block => {
          const isSelected = selected.includes(block.id);
          const exists = alreadyHave.includes(block.id);
          return (
            <Card
              key={block.id}
              onPress={() => toggle(block.id)}
              disabled={busy}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected, disabled: busy }}
              accessibilityLabel={`${block.input.label}, ${formatTimeWindow(
                block.input.startMinute,
                block.input.endMinute,
              )}`}
              style={styles.row}
            >
              <CheckMark checked={isSelected} />
              <View style={styles.text}>
                <Text style={styles.label} numberOfLines={2}>
                  {block.input.label}
                </Text>
                <Text style={styles.meta} numberOfLines={2}>
                  {`${formatTimeWindow(
                    block.input.startMinute,
                    block.input.endMinute,
                  )} · ${block.summary}`}
                </Text>
                {exists ? (
                  <Text style={styles.exists}>Already in your routine</Text>
                ) : null}
              </View>
            </Card>
          );
        })}
      </View>
    </OnboardingStepLayout>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    gap: hp(spacing.xs),
  },
  label: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
  },
  meta: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
  },
  exists: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.micro),
  },
});
