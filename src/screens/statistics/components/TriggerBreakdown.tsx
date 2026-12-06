/**
 * TriggerBreakdown — which triggers come up most often.
 *
 * Horizontal bars with the label and count directly on each row: no legend, no
 * axis. Bars are proportional to the most frequent trigger, which is the
 * comparison that matters here ("what dominates"), and the absolute count is
 * printed beside each one so nothing depends on reading bar length.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../../theme';
import { hp, wp } from '../../../utils/proportions';
import type { TriggerRow } from '../statisticsViewModel';

export type TriggerBreakdownProps = {
  rows: TriggerRow[];
};

export function TriggerBreakdown({ rows }: TriggerBreakdownProps) {
  return (
    <View style={styles.list}>
      {rows.map(row => (
        <View
          key={row.trigger}
          style={styles.row}
          accessible
          accessibilityLabel={`${row.trigger}, logged ${row.count} ${
            row.count === 1 ? 'time' : 'times'
          }`}
        >
          <Text style={styles.label} numberOfLines={1}>
            {row.trigger}
          </Text>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${Math.max(4, row.share * 100)}%` },
              ]}
            />
          </View>
          <Text style={styles.count}>{row.count}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: hp(10),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  label: {
    color: colors.textSecondary,
    fontSize: wp(typography.fontSize.label),
    width: wp(104),
    flexShrink: 0,
  },
  track: {
    flex: 1,
    height: hp(8),
    borderRadius: radius.pill,
    backgroundColor: colors.progressTrack,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  count: {
    color: colors.textPrimary,
    fontSize: wp(typography.fontSize.label),
    fontWeight: typography.fontWeight.semibold,
    width: wp(22),
    textAlign: 'right',
    ...typography.tabularNums,
  },
});
