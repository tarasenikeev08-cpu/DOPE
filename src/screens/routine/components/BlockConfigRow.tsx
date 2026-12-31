/**
 * BlockConfigRow — one block in the routine configuration.
 *
 * Tapping the row opens the editor; the arrows reorder. Remove lives inside
 * the editor rather than on the row, so a destructive action is never adjacent
 * to the two controls people tap most.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import {
  colors,
  radius,
  spacing,
  typography,
  useSection,
} from '../../../theme';
import { hp, touchHeight, touchWidth, wp } from '../../../utils/proportions';
import { formatTimeWindow } from '../../../utils/formatTime';
import { EVERY_DAY, type RoutineBlock } from '../../../data/models';

export type BlockConfigRowProps = {
  block: RoutineBlock;
  onEdit: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  disabled?: boolean;
};

export function BlockConfigRow({
  block,
  onEdit,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  disabled,
}: BlockConfigRowProps) {
  const window = formatTimeWindow(block.startMinute, block.endMinute);
  const days = block.daysOfWeek === EVERY_DAY ? 'Every day' : 'Weekdays';

  const section = useSection();
  const pressedArrow = { backgroundColor: section.cardPressed };

  return (
    <Card style={styles.row}>
      <Pressable
        onPress={onEdit}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${block.label}, ${window}, ${days}`}
        style={({ pressed }) => [styles.main, pressed && styles.mainPressed]}
      >
        <Text style={styles.label} numberOfLines={2}>
          {block.label}
        </Text>
        <Text style={styles.meta} numberOfLines={2}>
          {`${window} · ${days}`}
        </Text>
      </Pressable>

      <View style={styles.arrows}>
        <Pressable
          onPress={onMoveUp}
          disabled={disabled || !canMoveUp}
          accessibilityRole="button"
          accessibilityLabel={`Move ${block.label} up`}
          accessibilityState={{ disabled: disabled || !canMoveUp }}
          style={({ pressed }) => [
            styles.arrow,
            pressed && canMoveUp && pressedArrow,
          ]}
        >
          <Text style={[styles.arrowGlyph, !canMoveUp && styles.arrowDisabled]}>
            ↑
          </Text>
        </Pressable>
        <Pressable
          onPress={onMoveDown}
          disabled={disabled || !canMoveDown}
          accessibilityRole="button"
          accessibilityLabel={`Move ${block.label} down`}
          accessibilityState={{ disabled: disabled || !canMoveDown }}
          style={({ pressed }) => [
            styles.arrow,
            pressed && canMoveDown && pressedArrow,
          ]}
        >
          <Text
            style={[styles.arrowGlyph, !canMoveDown && styles.arrowDisabled]}
          >
            ↓
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    // The arrows and the label bring their own 44pt of height, so the card
    // gives back the padding they already contain.
    paddingVertical: spacing.sm,
    paddingRight: spacing.sm,
  },
  main: {
    flex: 1,
    justifyContent: 'center',
    gap: hp(spacing.xs),
    minHeight: touchHeight(52),
  },
  mainPressed: {
    opacity: 0.7,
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
    ...typography.tabularNums,
  },
  arrows: {
    flexDirection: 'row',
    gap: wp(spacing.xs),
  },
  arrow: {
    minWidth: touchWidth(40),
    minHeight: touchHeight(44),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  arrowGlyph: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.h3),
  },
  arrowDisabled: {
    color: colors.border,
  },
});
