/**
 * ReclaimedStats — "time reclaimed", as two figures that are actually measured.
 *
 * Focus time is a real sum of session durations. Blocked opens is a real count,
 * compared against the equal-length window before it.
 *
 * Note on wording: no attempt is made to convert blocked opens into "hours
 * saved" — there is no honest conversion factor, and inventing one would be
 * exactly the kind of flattering number this screen should not show. The two
 * measured figures are reported instead.
 *
 * Fewer blocked opens is an improvement, so the colour semantics here are
 * INVERTED relative to the Focus Score: down is good. The direction is also
 * stated in words, so colour is never the only signal.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card } from '../../../components/Card';
import { Stat } from '../../../components/Stat';
import { colors, spacing, typography } from '../../../theme';
import {
  BLOCKING_PHASE,
  blockingCopy,
} from '../../../features/blocking/blockingStatus';
import { useIsLargeType } from '../../../utils/largeType';
import { hp, wp } from '../../../utils/proportions';
import { formatDurationMs } from '../../../utils/formatDuration';
import type { ReclaimedAttempts, ReclaimedFocus } from '../statisticsViewModel';

export type ReclaimedStatsProps = {
  focus: ReclaimedFocus;
  attempts: ReclaimedAttempts;
  rangeDays: number;
};

export function ReclaimedStats({
  focus,
  attempts,
  rangeDays,
}: ReclaimedStatsProps) {
  const stacked = useIsLargeType();

  const attemptsCaption = (() => {
    if (!attempts.hasComparison) {
      return `No comparison for the previous ${rangeDays} days yet`;
    }
    const change = attempts.change ?? 0;
    if (change === 0) {
      return 'Unchanged on the previous period';
    }
    return change < 0
      ? `${Math.abs(change)} fewer than the previous ${rangeDays} days`
      : `${change} more than the previous ${rangeDays} days`;
  })();

  // Down is better for blocked opens.
  const attemptsColor =
    attempts.state === 'empty' && BLOCKING_PHASE === 'notBuilt'
      ? // Blocking says so in amber wherever it appears.
        colors.attentionText
      : !attempts.hasComparison
      ? colors.textMuted
      : attempts.direction === 'down'
      ? colors.trendUp
      : attempts.direction === 'up'
      ? colors.trendDown
      : colors.textMuted;

  return (
    <View style={[styles.row, stacked && styles.stacked]}>
      <Card style={stacked ? undefined : styles.tile}>
        <Stat
          label="Focus time"
          value={
            focus.state === 'empty' ? '—' : formatDurationMs(focus.totalMs)
          }
        />
        <Text style={styles.caption} numberOfLines={2}>
          {focus.state === 'empty'
            ? 'No sessions played yet'
            : `${focus.sessionCount} ${
                focus.sessionCount === 1 ? 'session' : 'sessions'
              } · ${formatDurationMs(focus.perDayMs)}/day`}
        </Text>
      </Card>

      <Card style={stacked ? undefined : styles.tile}>
        <Stat
          label="Blocked opens"
          value={attempts.state === 'empty' ? '—' : String(attempts.count)}
        />
        <Text
          style={[styles.caption, { color: attemptsColor }]}
          numberOfLines={2}
        >
          {attempts.state === 'empty'
            ? BLOCKING_PHASE === 'notBuilt'
              ? blockingCopy().short
              : 'Nothing recorded yet'
            : attemptsCaption}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stacked: {
    flexDirection: 'column',
  },
  tile: {
    flex: 1,
  },
  caption: {
    color: colors.textMuted,
    fontSize: wp(typography.fontSize.micro),
    marginTop: hp(spacing.xs),
  },
});
