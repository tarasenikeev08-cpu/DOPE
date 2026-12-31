/**
 * EmptyState — what a card shows before there is anything to show.
 *
 * A dashed well rather than a blank gap, so a new user reads "nothing here
 * yet" instead of "something failed to load". Used by every Statistics
 * section, because a brand-new account has no data at all.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography, useSection } from '../theme';
import { hp, wp } from '../utils/proportions';

export type EmptyStateProps = {
  title: string;
  message?: string;
  /** Lets a chart's empty state occupy the chart's height, so nothing jumps. */
  minHeight?: number;
};

export function EmptyState({ title, message, minHeight }: EmptyStateProps) {
  const section = useSection();
  return (
    <View
      style={[
        styles.well,
        { borderColor: section.line },
        minHeight ? { minHeight } : null,
      ]}
      accessible
      accessibilityLabel={message ? `${title}. ${message}` : title}
    >
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  well: {
    minHeight: hp(72),
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: wp(spacing.md),
    paddingVertical: hp(spacing.md),
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  title: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.medium,
    textAlign: 'center',
  },
  message: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    textAlign: 'center',
  },
});
