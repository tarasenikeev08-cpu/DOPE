/**
 * BlockStatusCard — whether blocking is actually running.
 *
 * It is not, and cannot be, in this build: the blocker is a native Screen Time
 * module that arrives in a later phase. So this card reports "not set up yet"
 * rather than inferring an active block from the routine.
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
import type { HomeBlockerStatus } from '../homeViewModel';

type BlockStatusCardProps = {
  blocker: HomeBlockerStatus;
  onPress: () => void;
};

export function BlockStatusCard({ blocker, onPress }: BlockStatusCardProps) {
  const { isEnforcing, intentCount } = blocker;

  const statusColor = isEnforcing ? colors.statusActive : colors.statusIdle;
  const intentLabel =
    intentCount === 0
      ? 'Nothing chosen yet'
      : `${intentCount} ${
          intentCount === 1 ? 'category' : 'categories'
        } chosen`;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={
        isEnforcing
          ? 'Blocking active. Open blocker setup.'
          : `Blocking not set up. ${intentLabel}. Open blocker setup.`
      }
    >
      <View style={styles.topRow}>
        <View style={styles.statusGroup}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Eyebrow color={statusColor}>
            {isEnforcing ? 'Blocking active' : 'Blocking not set up'}
          </Eyebrow>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>

      {/* Unclamped: this line IS the status, so it must stay readable. */}
      <Text style={styles.headline}>
        {isEnforcing ? 'Blocking active' : 'Not set up yet'}
      </Text>

      <View style={styles.footRow}>
        <Text style={styles.foot} numberOfLines={1}>
          Needs setting up on your device
        </Text>
        <Text style={styles.foot} numberOfLines={1}>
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
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.h3),
    fontWeight: typography.fontWeight.semibold,
    letterSpacing: typography.letterSpacing.tight,
    marginTop: hp(6),
  },
  footRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: hp(6),
    gap: spacing.md,
  },
  foot: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    flexShrink: 1,
  },
});
