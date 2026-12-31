/**
 * TierChip — how much a practice asks of you, at a glance.
 *
 * The tier is the single most decision-relevant fact about a library item, so
 * it gets a consistent mark wherever an item appears. Not colour-coded: the
 * label carries the meaning, which keeps it readable through the visual
 * rework and avoids adding another colour-only signal to the list already
 * queued for the palette pass.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { TIER_LABELS } from '../activities/library';
import type { ActivityTier } from '../data/models';
import { colors, radius, spacing, typography, useSection } from '../theme';
import { hp, wp } from '../utils/proportions';

export function TierChip({ tier }: { tier: ActivityTier }) {
  const section = useSection();
  return (
    <View style={[styles.chip, { borderColor: section.line }]}>
      <Text style={styles.label}>{TIER_LABELS[tier]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: wp(spacing.sm),
    paddingVertical: hp(spacing.xs),
  },
  label: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.micro),
    fontWeight: typography.fontWeight.medium,
  },
});
