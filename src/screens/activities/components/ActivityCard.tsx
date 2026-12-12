/**
 * ActivityCard — one library item, with whatever action the context needs.
 *
 * The same component serves browsing and the Journal's suggestion, because
 * they are the same pattern: an item, its tier, what it asks of you, and the
 * ways to respond. Giving the suggestion its own component would have let the
 * two drift.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { TierChip } from '../../../components/TierChip';
import { defaultSpanDays } from '../../../activities/library';
import type { ActivityDefinition } from '../../../data/models';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';

export type ActivityCardProps = {
  activity: ActivityDefinition;
  /** Primary action. Omitted when the item is already running. */
  onAdopt?: () => void;
  /** Secondary action. Only the suggestion surface offers this. */
  onDismiss?: () => void;
  adoptLabel?: string;
  /** Replaces the actions with a line of status, e.g. "Running". */
  statusLabel?: string;
  disabled?: boolean;
};

export function ActivityCard({
  activity,
  onAdopt,
  onDismiss,
  adoptLabel = 'Adopt',
  statusLabel,
  disabled = false,
}: ActivityCardProps) {
  const span = defaultSpanDays(activity);

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.name}>{activity.name}</Text>
        <TierChip tier={activity.tier} />
      </View>

      <Text style={styles.description}>{activity.description}</Text>

      {span !== null ? <Text style={styles.span}>{`${span} days`}</Text> : null}

      {/*
        What to expect, where not knowing would read as something going wrong
        — the caffeine headache being the case this exists for. Shown before
        the user commits, never after.
      */}
      {activity.whatToExpect ? (
        <View style={styles.expect}>
          <Text style={styles.expectLabel}>What to expect</Text>
          <Text style={styles.expectText}>{activity.whatToExpect}</Text>
        </View>
      ) : null}

      {/*
        Status and actions are independent, not either/or. A finished practice
        says "you have done this one" AND offers to repeat it; a running one
        says so and is simply given no actions by its caller. Coupling them
        meant the repeat button silently disappeared.
      */}
      {statusLabel ? <Text style={styles.status}>{statusLabel}</Text> : null}

      {onAdopt || onDismiss ? (
        <View style={styles.actions}>
          {onAdopt ? (
            <Button
              label={adoptLabel}
              onPress={onAdopt}
              disabled={disabled}
              accessibilityLabel={`${adoptLabel} ${activity.name}`}
              style={styles.action}
            />
          ) : null}
          {onDismiss ? (
            <Button
              label="Not for me"
              variant="quiet"
              onPress={onDismiss}
              disabled={disabled}
              accessibilityLabel={`Dismiss ${activity.name}`}
              style={styles.action}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  name: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.body),
    fontWeight: typography.fontWeight.medium,
    letterSpacing: typography.letterSpacing.tight,
  },
  description: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    lineHeight: wp(typography.fontSize.label) * typography.lineHeight.normal,
  },
  span: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    ...typography.tabularNums,
  },
  expect: {
    gap: hp(2),
    borderLeftWidth: 2,
    borderLeftColor: colors.warning,
    paddingLeft: spacing.sm,
    marginTop: hp(2),
  },
  expectLabel: {
    color: colors.warning,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.wide,
  },
  expectText: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.normal,
  },
  status: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.medium,
    marginTop: hp(2),
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: hp(2),
  },
  action: {
    flex: 1,
  },
});
