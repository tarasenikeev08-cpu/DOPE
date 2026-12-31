/**
 * ChecklistRow — one routine block for today, as a card you tick.
 *
 * The whole card is the target, not just the box: it is the largest, easiest
 * thing to hit, and checking a block off should be the cheapest action here.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { CheckMark } from '../../../components/CheckMark';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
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
    <Card
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isDone, disabled }}
      accessibilityLabel={`${block.label}, ${window}`}
      style={styles.row}
    >
      <CheckMark checked={isDone} />

      <View style={styles.text}>
        <Text
          style={[styles.label, isDone && styles.labelDone]}
          numberOfLines={2}
        >
          {block.label}
        </Text>
        <Text style={styles.window}>{window}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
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
  labelDone: {
    color: colors.textMuted,
  },
  window: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
});
