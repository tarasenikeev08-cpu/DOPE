/**
 * Placeholder — shared empty-screen body for the v1 scaffold.
 *
 * Every placeholder screen renders this so the skeleton is consistent AND
 * demonstrates the ONE-FLEX-GAP rule: an eyebrow+title region pinned at the
 * top, an optional action region at the bottom, and exactly one flex spacer
 * between them. Features replace this content screen-by-screen later.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Screen } from './layout/Screen';
import { colors, radius, spacing, typography } from '../theme';
import { hp, touchHeight, wp } from '../utils/proportions';

export type PlaceholderAction = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost';
};

type PlaceholderProps = {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: PlaceholderAction[];
};

export function Placeholder({
  eyebrow,
  title,
  description,
  actions,
}: PlaceholderProps) {
  return (
    <Screen>
      {/* Top region */}
      <View style={styles.header}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <Text style={styles.title}>{title}</Text>
        {description ? (
          <Text style={styles.description}>{description}</Text>
        ) : null}
      </View>

      {/* THE single flex gap */}
      <View style={styles.gap}>
        <View style={styles.stub}>
          <Text style={styles.stubLabel}>Scaffold placeholder</Text>
        </View>
      </View>

      {/* Bottom region */}
      {actions && actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map(action => (
            <Button key={action.label} {...action} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function Button({ label, onPress, variant = 'primary' }: PlaceholderAction) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      // Without these it announces as plain text: the label is a child Text,
      // which VoiceOver reads, but nothing tells it this is a button.
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.button,
        isPrimary ? styles.buttonPrimary : styles.buttonGhost,
        pressed && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonLabel, !isPrimary && styles.buttonLabelGhost]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: hp(24),
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.accent,
    fontSize: wp(typography.fontSize.caption),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h1),
    fontWeight: typography.fontWeight.bold,
    letterSpacing: typography.letterSpacing.tight,
  },
  description: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.body),
    lineHeight: wp(typography.fontSize.body) * typography.lineHeight.normal,
  },
  gap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stub: {
    width: '100%',
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    paddingVertical: hp(40),
    alignItems: 'center',
    backgroundColor: colors.surface,
  } as ViewStyle,
  stubLabel: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
    letterSpacing: typography.letterSpacing.wide,
    textTransform: 'uppercase',
  },
  actions: {
    gap: spacing.md,
    paddingBottom: hp(8),
  },
  button: {
    // minHeight, not height: the label must be able to grow with Dynamic Type.
    minHeight: touchHeight(52),
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: {
    backgroundColor: colors.accentFill,
  },
  buttonGhost: {
    backgroundColor: colors.transparent,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonLabel: {
    color: colors.textOnAccent,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.semibold,
  },
  buttonLabelGhost: {
    color: colors.textPrimary,
  },
});
