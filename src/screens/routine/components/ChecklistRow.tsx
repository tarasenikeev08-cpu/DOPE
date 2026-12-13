/**
 * ChecklistRow — one routine block for today, with its completion state.
 *
 * The whole row is the target, not just the box: it is the largest, easiest
 * thing to hit, and checking a block off should be the cheapest action here.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import { formatTimeWindow } from '../../../utils/formatTime';
import type { ChecklistItem } from '../routineViewModel';

export type ChecklistRowProps = {
  item: ChecklistItem;
  onToggle: () => void;
  disabled?: boolean;
};

export function ChecklistRow({ item, onToggle, disabled }: ChecklistRowProps) {
  const { block, isDone } = item;
  const window = formatTimeWindow(block.startMinute, block.endMinute);

  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isDone, disabled }}
      accessibilityLabel={`${block.label}, ${window}`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.box, isDone && styles.boxChecked]}>
        {isDone ? <Text style={styles.check}>✓</Text> : null}
      </View>

      <View style={styles.text}>
        <Text
          style={[styles.label, isDone && styles.labelDone]}
          numberOfLines={2}
        >
          {block.label}
        </Text>
        <Text style={styles.window}>{window}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchHeight(60),
    paddingVertical: hp(8),
  },
  rowPressed: {
    opacity: 0.7,
  },
  box: {
    width: wp(26),
    height: wp(26),
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    backgroundColor: colors.accentFill,
    borderColor: colors.accent,
  },
  check: {
    color: colors.textOnAccent,
    fontSize: wp(15),
    fontWeight: typography.fontWeight.bold,
    lineHeight: wp(15) * typography.lineHeight.tight,
  },
  text: {
    flex: 1,
    gap: hp(2),
  },
  label: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
  },
  labelDone: {
    color: colors.textMuted,
  },
  window: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
});
