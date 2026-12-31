/**
 * Button — the action primitive.
 *
 * Three variants, which is all this product needs: `primary` for the one
 * committing action on a screen, `ghost` for a secondary action of equal
 * weight, `quiet` for a low-stakes or destructive text action that must not
 * compete with the primary.
 *
 * Always a pill. A filled button's label is near-black on every hue, because
 * white measures under 3.5:1 on all of them.
 *
 * Height clears the 44pt touch-target minimum at every device size, and the
 * label scales with Dynamic Type.
 */
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typography, useSection } from '../theme';
import { hp, touchHeight, wp } from '../utils/proportions';

export type ButtonVariant = 'primary' | 'ghost' | 'quiet';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Amber: the label of a `quiet` button, or the fill of a `primary` one. */
  destructive?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  destructive = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const section = useSection();
  const labelColor = disabled
    ? colors.textMuted
    : variant === 'primary'
    ? colors.onFill
    : destructive
    ? colors.danger
    : colors.textPrimary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && {
          backgroundColor: destructive ? colors.attentionFill : section.fill,
        },
        variant === 'ghost' && styles.ghost,
        variant === 'quiet' && styles.quiet,
        disabled &&
          variant !== 'quiet' && { backgroundColor: section.cardPressed },
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={styles.inner}>
        <Text
          style={[
            styles.label,
            variant === 'quiet' && styles.labelQuiet,
            { color: labelColor },
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchHeight(56),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: wp(spacing.md),
  },
  inner: {
    paddingVertical: hp(spacing.xs),
  },
  ghost: {
    backgroundColor: colors.transparent,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  quiet: {
    backgroundColor: colors.transparent,
    minHeight: touchHeight(44),
  },
  pressed: {
    opacity: 0.82,
  },
  label: {
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
  },
  labelQuiet: {
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
  },
});
