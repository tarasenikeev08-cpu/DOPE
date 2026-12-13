/**
 * Button — the action primitive.
 *
 * Three variants, which is all this product needs: `primary` for the one
 * committing action on a screen, `ghost` for a secondary action of equal
 * weight, `quiet` for a low-stakes or destructive text action that must not
 * compete with the primary.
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
import { colors, radius, typography } from '../theme';
import { hp, touchHeight, wp } from '../utils/proportions';

export type ButtonVariant = 'primary' | 'ghost' | 'quiet';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Tints a `quiet` button as destructive. */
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
  const labelColor = disabled
    ? colors.textMuted
    : variant === 'primary'
    ? colors.textOnAccent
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
        variant === 'primary' && styles.primary,
        variant === 'ghost' && styles.ghost,
        variant === 'quiet' && styles.quiet,
        disabled && styles.disabled,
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
    minHeight: touchHeight(52),
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: wp(16),
  },
  inner: {
    paddingVertical: hp(4),
  },
  primary: {
    backgroundColor: colors.accentFill,
  },
  ghost: {
    backgroundColor: colors.transparent,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  quiet: {
    backgroundColor: colors.transparent,
    minHeight: touchHeight(44),
  },
  disabled: {
    backgroundColor: colors.surface,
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
