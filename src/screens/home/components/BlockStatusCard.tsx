/**
 * BlockStatusCard — whether blocking is actually running.
 *
 * It is not, and cannot be, in this build: the blocker is a native Screen Time
 * module that arrives in a later phase. So this card reports "Not built yet"
 * rather than inferring an active block from the routine. Every word comes
 * from features/blocking/blockingStatus, which explains why it is not
 * "Not set up" and not "Awaiting approval".
 *
 * That distinction matters more than it looks. An earlier version derived
 * "BLOCKING ACTIVE" from whether a routine window covered the current minute —
 * which would have told the user their apps were being withheld while nothing
 * whatsoever was being withheld. A routine block records what someone intends
 * to do; it is not evidence that an app was blocked.
 *
 * Visual structure is unchanged from the shell: status dot + eyebrow, a
 * headline, and a two-item footer row.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { blockingCopy } from '../../../features/blocking/blockingStatus';
import type { HomeBlockerStatus } from '../homeViewModel';

type BlockStatusCardProps = {
  blocker: HomeBlockerStatus;
  onPress: () => void;
};

export function BlockStatusCard({ blocker, onPress }: BlockStatusCardProps) {
  const { isEnforcing, phase, intentCount } = blocker;
  const copy = blockingCopy(phase, isEnforcing);

  // Terracotta is the attention hue, from a different family to ochre so a
  // state that wants looking at can never be read as a good one.
  const statusColor = isEnforcing ? colors.statusActive : colors.blockingText;
  const intentLabel =
    intentCount === 0
      ? 'Nothing chosen yet'
      : `${intentCount} ${
          intentCount === 1 ? 'category' : 'categories'
        } chosen`;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${copy.eyebrow}. ${copy.detail}. ${intentLabel}. Open blocker setup.`}
    >
      <View style={styles.topRow}>
        <View style={styles.statusGroup}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Eyebrow color={statusColor}>{copy.eyebrow}</Eyebrow>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>

      {/* Unclamped: this line IS the status, so it must stay readable. */}
      <Text style={styles.headline}>{copy.headline}</Text>

      {/*
        Two lines each, not one: these share the card's width, so each gets
        about 27 characters on a line — less than either string needs, and
        less still at any Dynamic Type above the default.
      */}
      <View style={styles.footRow}>
        <Text style={styles.foot} numberOfLines={2}>
          {copy.detail}
        </Text>
        <Text style={[styles.foot, styles.footEnd]} numberOfLines={2}>
          {intentLabel}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: wp(7),
    height: wp(7),
    borderRadius: wp(7) / 2,
  },
  chevron: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.h3),
    lineHeight: wp(typography.fontSize.h3),
  },
  headline: {
    color: colors.blockingText,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
    marginTop: hp(6),
  },
  footRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: hp(6),
    gap: spacing.md,
  },
  foot: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    lineHeight: wp(typography.fontSize.micro) * typography.lineHeight.snug,
    flexShrink: 1,
  },
  footEnd: {
    textAlign: 'right',
  },
});
