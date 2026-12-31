/**
 * ChecklistRow — one routine block for today, as a row you tick.
 *
 * Three columns: when it starts, what it is, and the circle. The start times
 * are one width, so every name begins on the same line, and the circle ends on
 * the card's padding. The whole row is the target, not just the circle.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckMark } from '../../../components/CheckMark';
import { colors, spacing, typography, useSection } from '../../../theme';
import { hp, touchHeight, wp } from '../../../utils/proportions';
import { formatMinuteOfDay, formatTimeWindow } from '../../../utils/formatTime';
import { useIsLargeType } from '../../../utils/largeType';
import type { ChecklistItem } from '../routineViewModel';

export type ChecklistRowProps = {
  item: ChecklistItem;
  /** The first row has no line above it. */
  isFirst: boolean;
  onToggle: () => void;
  disabled?: boolean;
};

export function ChecklistRow({
  item,
  isFirst,
  onToggle,
  disabled,
}: ChecklistRowProps) {
  const section = useSection();
  const stacked = useIsLargeType();
  const { block, isDone } = item;
  const window = formatTimeWindow(block.startMinute, block.endMinute);

  return (
    <Pressable
      testID="checklist-row"
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isDone, disabled }}
      accessibilityLabel={`${block.label}, ${window}`}
      style={({ pressed }) => [
        styles.target,
        pressed && { backgroundColor: section.cardPressed },
      ]}
    >
      <View
        style={[
          styles.row,
          !isFirst && styles.divided,
          !isFirst && { borderTopColor: section.line },
        ]}
      >
        <View style={[styles.text, stacked && styles.textStacked]}>
          <Text style={[styles.time, stacked && styles.timeStacked]}>
            {formatMinuteOfDay(block.startMinute)}
          </Text>
          <Text
            style={[
              styles.label,
              stacked ? null : styles.labelBeside,
              isDone && styles.labelDone,
            ]}
            numberOfLines={2}
          >
            {block.label}
          </Text>
        </View>
        <CheckMark checked={isDone} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    // The dividers stop at the card's padding; the touch area does not.
    paddingHorizontal: spacing.card,
  },
  row: {
    minHeight: touchHeight(72),
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(spacing.md),
    paddingVertical: hp(spacing.sm),
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  /** At the largest type sizes the time goes above the name. */
  textStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  time: {
    width: wp(64),
    color: colors.textLabel,
    fontSize: wp(typography.fontSize.label),
    ...typography.tabularNums,
  },
  timeStacked: {
    width: 'auto',
  },
  label: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
  },
  labelBeside: {
    flex: 1,
  },
  labelDone: {
    color: colors.textLabel,
  },
});
