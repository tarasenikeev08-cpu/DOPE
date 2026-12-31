/**
 * PracticeRow — one running practice, and how today went.
 *
 * Kept / Missed, with tapping the chosen one again clearing it — the same
 * idiom as the onboarding chips, and the reason it matters here is that
 * the data model distinguishes "not recorded" from "missed". Without a way
 * back to unrecorded, a mis-tap would be indistinguishable from a real slip,
 * and part 2's analysis would read it as one.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Pill } from '../../../components/Pill';
import { TierChip } from '../../../components/TierChip';
import type { ActivityDayStatus } from '../../../data/models';
import type { ActivityDayView } from '../../../activities';
import { colors, spacing, typography } from '../../../theme';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, wp } from '../../../utils/proportions';

const OPTIONS: { value: ActivityDayStatus; label: string }[] = [
  { value: 'kept', label: 'Kept' },
  { value: 'missed', label: 'Missed' },
];

export type PracticeRowProps = {
  view: ActivityDayView;
  onSet: (status: ActivityDayStatus) => void;
  onClear: () => void;
  disabled?: boolean;
};

export function PracticeRow({
  view,
  onSet,
  onClear,
  disabled = false,
}: PracticeRowProps) {
  const stacked = useIsLargeType();
  const name = view.definition?.name ?? view.adoption.activityId;

  // Multi-day practices say where they are in the span; a one-day practice
  // has no span, so it says nothing rather than "day 1 of 1".
  const progress =
    view.dayNumber !== null && view.totalDays !== null
      ? `Day ${view.dayNumber} of ${view.totalDays} · ${view.keptDays} kept`
      : null;

  return (
    <Card style={styles.row}>
      <View style={styles.head}>
        <View style={styles.naming}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          {progress ? <Text style={styles.progress}>{progress}</Text> : null}
        </View>
        <TierChip tier={view.adoption.tier} />
      </View>

      <View
        style={[styles.options, stacked && styles.optionsStacked]}
        accessibilityRole="radiogroup"
        accessibilityLabel={`${name}, today`}
      >
        {OPTIONS.map(option => {
          const selected = view.status === option.value;
          return (
            <Pill
              key={option.value}
              label={option.label}
              selected={selected}
              onPress={() => (selected ? onClear() : onSet(option.value))}
              role="radio"
              disabled={disabled}
              grow={!stacked}
              accessibilityLabel={`${name}, ${option.label}`}
              accessibilityHint={selected ? 'Tap again to clear' : undefined}
            />
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  naming: {
    flex: 1,
    gap: hp(spacing.xs),
  },
  name: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
  },
  progress: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
  options: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  optionsStacked: {
    flexDirection: 'column',
  },
});
