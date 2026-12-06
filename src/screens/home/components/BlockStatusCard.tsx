/**
 * BlockStatusCard — is blocking on right now, and what is next.
 *
 * The status dot plus a tinted eyebrow is the whole signal; the card does not
 * change colour wholesale, which would shout. Blocked-attempt count lives here
 * because it is the blocker's own data — and it is a count only, since Apple's
 * Screen Time tokens are opaque and the app cannot know which app was opened.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Eyebrow } from '../../../components/Eyebrow';
import { colors, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import { formatDuration, type HomeBlockStatus } from '../homeViewModel';

type BlockStatusCardProps = {
  block: HomeBlockStatus;
  onPress: () => void;
};

export function BlockStatusCard({ block, onPress }: BlockStatusCardProps) {
  const {
    isActive,
    currentLabel,
    minutesRemaining,
    nextLabel,
    nextTimeLabel,
    attemptsToday,
  } = block;

  const statusColor = isActive ? colors.statusActive : colors.statusIdle;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={
        isActive
          ? `Blocking active. ${currentLabel}, ${
              minutesRemaining ? formatDuration(minutesRemaining) : ''
            } left. Open blocker setup.`
          : 'Blocking idle. Open blocker setup.'
      }
    >
      <View style={styles.topRow}>
        <View style={styles.statusGroup}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Eyebrow color={statusColor}>
            {isActive ? 'Blocking active' : 'Blocking idle'}
          </Eyebrow>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>

      <Text style={styles.headline} numberOfLines={1}>
        {isActive && currentLabel ? currentLabel : 'No window open'}
        {isActive && minutesRemaining !== null ? (
          <Text style={styles.headlineMuted}>
            {`  ${formatDuration(minutesRemaining)} left`}
          </Text>
        ) : null}
      </Text>

      <View style={styles.footRow}>
        <Text style={styles.foot} numberOfLines={1}>
          {nextLabel && nextTimeLabel
            ? `Next · ${nextLabel} ${nextTimeLabel}`
            : 'Nothing else scheduled today'}
        </Text>
        <Text style={styles.foot}>
          <Text style={styles.footValue}>{String(attemptsToday)}</Text>
          {attemptsToday === 1 ? ' attempt' : ' attempts'}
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
  headlineMuted: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.regular,
    ...typography.tabularNums,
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
  footValue: {
    color: colors.textSecondary,
    fontWeight: typography.fontWeight.semibold,
    ...typography.tabularNums,
  },
});
