/**
 * Pill — anything you can select.
 *
 * Trigger tags, onboarding choices, a block's type, a date range and a
 * practice's outcome are one control. Selected is outlined in the section's hue
 * over a tint of it, with a white label; unselected has no outline and a grey
 * one. The outline is there or it is not, so the hue is never the only
 * difference.
 */
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typography, useSection } from '../theme';
import { hp, touchHeight, wp } from '../utils/proportions';

export type PillProps = {
  label: string;
  /** Optional second line, e.g. what a category covers. */
  detail?: string;
  selected: boolean;
  onPress: () => void;
  /** `checkbox` when several can be on at once, `radio` when only one can. */
  role: 'checkbox' | 'radio';
  disabled?: boolean;
  /** Shares the row equally with its neighbours. */
  grow?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

export function Pill({
  label,
  detail,
  selected,
  onPress,
  role,
  disabled = false,
  grow = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: PillProps) {
  const section = useSection();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={
        role === 'checkbox'
          ? { checked: selected, disabled }
          : { selected, disabled }
      }
      accessibilityLabel={
        accessibilityLabel ?? (detail ? `${label}, ${detail}` : label)
      }
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.pill,
        grow ? styles.grow : styles.hug,
        { backgroundColor: section.control },
        pressed && { backgroundColor: section.cardPressed },
        selected && {
          backgroundColor: section.tint,
          borderColor: section.fill,
        },
        pressed && selected && styles.pressedSelected,
        style,
      ]}
    >
      <Text
        style={[styles.label, selected && styles.labelSelected]}
        numberOfLines={grow ? 1 : 2}
      >
        {label}
      </Text>
      {detail ? (
        <Text
          style={[styles.detail, selected && styles.detailSelected]}
          numberOfLines={2}
        >
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: touchHeight(44),
    justifyContent: 'center',
    paddingVertical: hp(spacing.xs),
    borderRadius: radius.pill,
    // Always there, so a pill does not grow when it is chosen.
    borderWidth: 1,
    borderColor: colors.transparent,
  },
  hug: {
    paddingHorizontal: wp(spacing.md),
  },
  grow: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: wp(spacing.sm),
  },
  pressedSelected: {
    opacity: 0.82,
  },
  label: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    ...typography.tabularNums,
  },
  labelSelected: {
    color: colors.textPrimary,
  },
  detail: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(spacing.xs),
  },
  detailSelected: {
    color: colors.textSecondary,
  },
});
