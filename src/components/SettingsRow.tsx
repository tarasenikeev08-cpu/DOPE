/**
 * SettingsRow — one line in a settings list.
 *
 * Extracted because Settings alone needs eight of them, in three variants:
 * navigational (chevron), informational (a value, not tappable) and
 * destructive. Rows sit inside a Card with hairline dividers, matching the
 * list idiom already used on Routine and Soundwaves.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../theme';
import { hp, touchHeight, wp } from '../utils/proportions';

export type SettingsRowProps = {
  label: string;
  /** Second line under the label. */
  detail?: string;
  /** Right-aligned value, for informational rows. */
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  /** Shows the value in amber: a state that needs attention, e.g. blocking. */
  attention?: boolean;
  disabled?: boolean;
};

export function SettingsRow({
  label,
  detail,
  value,
  onPress,
  destructive = false,
  attention = false,
  disabled = false,
}: SettingsRowProps) {
  const body = (
    <View style={styles.inner}>
      <View style={styles.text}>
        <Text
          style={[
            styles.label,
            destructive && styles.labelDestructive,
            disabled && styles.labelDisabled,
          ]}
          numberOfLines={2}
        >
          {label}
        </Text>
        {detail ? (
          // Three lines, not two: at 11px in this column two lines hold about
          // 82 characters, and the rows that explain WHY something is
          // unavailable do not fit in that. The row is minHeight-based, so it
          // grows rather than clipping.
          <Text style={styles.detail} numberOfLines={3}>
            {detail}
          </Text>
        ) : null}
      </View>

      {value ? (
        <Text
          style={[styles.value, attention && styles.valueAttention]}
          numberOfLines={2}
        >
          {value}
        </Text>
      ) : null}
      {onPress && !disabled ? <Text style={styles.chevron}>›</Text> : null}
    </View>
  );

  if (!onPress || disabled) {
    // One stop for a screen reader, not three loose fragments.
    return (
      <View
        style={styles.row}
        accessible
        accessibilityLabel={[value ? `${label}: ${value}` : label, detail]
          .filter(Boolean)
          .join('. ')}
      >
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[value ? `${label}: ${value}` : label, detail]
        .filter(Boolean)
        .join('. ')}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touchHeight(56),
    justifyContent: 'center',
    paddingVertical: hp(spacing.sm),
  },
  rowPressed: {
    opacity: 0.7,
  },
  inner: {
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
  labelDestructive: {
    color: colors.danger,
  },
  labelDisabled: {
    color: colors.textMuted,
  },
  detail: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  value: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    ...typography.tabularNums,
  },
  valueAttention: {
    color: colors.attentionText,
  },
  chevron: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.h3),
    lineHeight: wp(typography.fontSize.h3),
  },
});
