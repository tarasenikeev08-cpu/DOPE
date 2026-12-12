/**
 * PracticeRow — one running practice, and how today went.
 *
 * Kept / Missed, with tapping the chosen one again clearing it — the same
 * idiom as the journal's RatingScale, and the reason it matters here is that
 * the data model distinguishes "not recorded" from "missed". Without a way
 * back to unrecorded, a mis-tap would be indistinguishable from a real slip,
 * and part 2's analysis would read it as one.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TierChip } from '../../../components/TierChip';
import type { ActivityDayStatus } from '../../../data/models';
import type { ActivityDayView } from '../../../activities';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';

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
  const name = view.definition?.name ?? view.adoption.activityId;

  // Multi-day practices say where they are in the span; a one-day practice
  // has no span, so it says nothing rather than "day 1 of 1".
  const progress =
    view.dayNumber !== null && view.totalDays !== null
      ? `Day ${view.dayNumber} of ${view.totalDays} · ${view.keptDays} kept`
      : null;

  return (
    <View style={styles.row}>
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
        style={styles.options}
        accessibilityRole="radiogroup"
        accessibilityLabel={`${name}, today`}
      >
        {OPTIONS.map(option => {
          const selected = view.status === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => (selected ? onClear() : onSet(option.value))}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              accessibilityLabel={`${name}, ${option.label}`}
              accessibilityHint={selected ? 'Tap again to clear' : undefined}
              style={({ pressed }) => [
                styles.option,
                selected && styles.optionSelected,
                pressed && styles.optionPressed,
              ]}
            >
              <Text
                style={[
                  styles.optionLabel,
                  selected && styles.optionSelectedLabel,
                ]}
                numberOfLines={1}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingVertical: hp(10),
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  naming: {
    flex: 1,
    gap: hp(2),
  },
  name: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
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
  option: {
    flex: 1,
    minHeight: touchHeight(44),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSunken,
  },
  optionSelected: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.borderStrong,
    borderWidth: 1.5,
  },
  optionPressed: {
    opacity: 0.7,
  },
  optionLabel: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
  optionSelectedLabel: {
    color: colors.textPrimary,
    fontWeight: typography.fontWeight.semibold,
  },
});
